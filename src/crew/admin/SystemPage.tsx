import { useQuery } from "@tanstack/react-query";
import { API_MODE } from "../../config/runtime";
import { apiRequest } from "../../services/apiClient";
import { useAuthStore } from "../../state/authStore";
import { isAdminRole } from "../../lib/isAdmin";

type ServiceStatus = {
  status: "healthy" | "degraded" | "unavailable" | "not_configured";
  mode?: string;
};
type SystemStatus = {
  environment: string;
  frontend_backend_connectivity: { frontend: string; backend: string };
  services: Record<string, ServiceStatus>;
  warnings: { code: string; message: string }[];
  checked_at: string;
};

const DEMO_CHECKS = [
  ["Database", "Orders, stock and accounts"],
  ["Cache", "Fast catalogue pages"],
  ["Payments", "Cash on delivery records"],
  ["Mail", "Order and reset emails"],
  ["Courier", "Delivery status updates"],
] as const;

export function AdminSystemPage() {
  const user = useAuthStore((state) => state.user);
  const query = useQuery({
    queryKey: ["admin-system-status"],
    queryFn: () => apiRequest<SystemStatus>("/api/admin/system/status"),
    enabled: API_MODE && isAdminRole(user?.role),
    refetchInterval: 30_000,
    retry: false,
  });

  if (!API_MODE)
    return (
      <>
        <section className="oc-panel oc-error">
          <p className="oc-kicker">Demo mode</p>
          <h2>Service checks need the live API.</h2>
          <p>
            Run the store against the API to see database, cache, payments and
            mail health here.
          </p>
        </section>
        {/* What this page watches once connected: the same tiles, idle. */}
        <div className="oc-services" aria-label="Checks once connected">
          {DEMO_CHECKS.map(([name, what], index) => (
            <article
              key={name}
              className="oc-service status-not_configured"
              style={{ "--i": index } as React.CSSProperties}
            >
              <i aria-hidden="true" />
              <span>{name}</span>
              <strong>Not connected</strong>
              <small>{what}</small>
            </article>
          ))}
        </div>
      </>
    );
  if (query.isPending)
    return (
      <p className="oc-waiting" role="status">
        Checking services…
      </p>
    );
  if (query.isError)
    return (
      <section className="oc-panel oc-error" role="alert">
        <p className="oc-kicker">Status check failed</p>
        <h2>The diagnostics endpoint didn’t answer.</h2>
        <p>
          {query.error instanceof Error
            ? query.error.message
            : "Try again in a moment."}
        </p>
        <button
          type="button"
          className="oc-button oc-button--gold"
          onClick={() => void query.refetch()}
        >
          Try again
        </button>
      </section>
    );
  const status = query.data;
  return (
    <>
      <section className="oc-kpis oc-kpis--four" aria-label="Environment">
        {[
          ["Environment", status.environment],
          ["Storefront", status.frontend_backend_connectivity.frontend],
          ["API", status.frontend_backend_connectivity.backend],
          ["Last check", new Date(status.checked_at).toLocaleTimeString()],
        ].map(([label, value], index) => (
          <article
            key={label}
            className="oc-kpi"
            style={{ "--i": index } as React.CSSProperties}
          >
            <span className="oc-kpi-label">{label}</span>
            <strong className="oc-kpi-text">{value}</strong>
          </article>
        ))}
      </section>
      <div className="oc-services" aria-label="Service status">
        {Object.entries(status.services).map(([name, service], index) => (
          <article
            key={name}
            className={`oc-service status-${service.status}`}
            style={{ "--i": index } as React.CSSProperties}
          >
            <i aria-hidden="true" />
            <span>{name.replaceAll("_", " ")}</span>
            <strong>{service.status.replaceAll("_", " ")}</strong>
            {service.mode && <small>Mode: {service.mode}</small>}
          </article>
        ))}
      </div>
      <section className="oc-panel">
        <header className="oc-panel-head">
          <div>
            <p className="oc-kicker">Configuration</p>
            <h2>
              {status.warnings.length
                ? `${status.warnings.length} warnings`
                : "No warnings"}
            </h2>
          </div>
        </header>
        {status.warnings.length ? (
          <ul className="oc-warnings">
            {status.warnings.map((warning) => (
              <li key={warning.code}>
                <b className="mono">{warning.code}</b>
                <span>{warning.message}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="oc-plain">
            Everything is configured the way the API expects.
          </p>
        )}
        <p className="oc-plain oc-small">
          Only service states and safe warning codes are shown, never secrets,
          connection strings or keys. Refreshes every 30 seconds.
        </p>
      </section>
    </>
  );
}
