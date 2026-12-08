import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
  useOutletContext,
} from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import type {
  AdminData,
  AdminMetrics,
  MetricRange,
  ServerMetrics,
} from "../../domain/admin";
import { isAdminRole } from "../../lib/isAdmin";
import { computeAdminMetrics } from "../../services/adminAnalytics";
import { apiAuthService } from "../../services/apiAuthService";
import { useAuthStore } from "../../state/authStore";
import { useAdminData } from "./parts/useAdminData";
import { useAdminMetrics } from "./parts/useAdminMetrics";
import { Icon } from "./ui";
import {
  AudienceView,
  GrowthView,
  OrdersView,
  OverviewView,
  ProductsView,
} from "./views";
import "./admin.css";

const SystemPage = lazy(() =>
  import("./SystemPage").then((m) => ({ default: m.AdminSystemPage })),
);

const RANGES: MetricRange[] = [7, 30, 90];

const NAV = [
  {
    to: "/admin",
    end: true,
    icon: "overview",
    label: "Overview",
    title: "Store signals",
  },
  { to: "/admin/orders", icon: "orders", label: "Orders", title: "Orders" },
  {
    to: "/admin/products",
    icon: "products",
    label: "Products & stock",
    title: "Products & stock",
  },
  {
    to: "/admin/audience",
    icon: "audience",
    label: "Customers & demand",
    title: "Customers & demand",
  },
  {
    to: "/admin/growth",
    icon: "growth",
    label: "Growth model",
    title: "Growth model",
  },
  {
    to: "/admin/system",
    icon: "system",
    label: "System",
    title: "System status",
  },
] as const;

export type ConsoleContext = {
  data: AdminData;
  metrics: AdminMetrics;
  model: ServerMetrics | undefined;
  rangeDays: MetricRange;
  currency: string;
  refresh: () => void;
};

export const useConsole = () => useOutletContext<ConsoleContext | null>();

/** The storefront layout restores the session; the console stands alone, so it does it too. */
function useSession() {
  const initialized = useAuthStore((state) => state.initialized);
  const setInitialized = useAuthStore((state) => state.setInitialized);
  useEffect(() => {
    if (!API_MODE || initialized) return;
    let alive = true;
    apiAuthService
      .currentUser()
      .catch(() => null)
      .finally(() => {
        if (alive) setInitialized();
      });
    return () => {
      alive = false;
    };
  }, [initialized, setInitialized]);
  return !API_MODE || initialized;
}

function Waiting({ label }: { label: string }) {
  return (
    <div className="oc-waiting" role="status" aria-busy="true">
      <span className="oc-orbit" aria-hidden="true">
        <i />
      </span>
      {label}
    </div>
  );
}

/** Frontend gate only; the API stays the authority on admin access. */
function Gate({ children }: { children: React.ReactNode }) {
  const ready = useSession();
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  if (!ready) return <Waiting label="Restoring your session…" />;
  if (API_MODE && !user)
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (API_MODE && !isAdminRole(user?.role))
    return (
      <section className="oc-locked">
        <p className="oc-kicker">Owner console</p>
        <h1>This room is for the crew that runs the store.</h1>
        <p>Sign in with an administrator account to see the store’s numbers.</p>
        <Link className="oc-button oc-button--gold" to="/login">
          Sign in
        </Link>
      </section>
    );
  return <>{children}</>;
}

function Shell() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [rangeDays, setRangeDays] = useState<MetricRange>(30);
  const query = useAdminData(rangeDays);
  const model = useAdminMetrics(rangeDays);
  const metrics = useMemo(
    () => (query.data ? computeAdminMetrics(query.data, rangeDays) : null),
    [query.data, rangeDays],
  );
  const currency =
    query.data?.products[0]?.currency ??
    query.data?.orders[0]?.currency ??
    "EGP";
  const here =
    NAV.find((item) =>
      "end" in item
        ? location.pathname.replace(/\/$/, "") === item.to
        : location.pathname.startsWith(item.to),
    ) ?? NAV[0];
  const isSystem = here.to === "/admin/system";

  useEffect(() => {
    document.title = `${here.title} — CREW owner console`;
  }, [here.title]);

  const refresh = () => {
    void query.refetch();
    void model.refetch();
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  const context: ConsoleContext | null =
    query.data && metrics
      ? {
          data: query.data,
          metrics,
          model: model.data,
          rangeDays,
          currency,
          refresh,
        }
      : null;

  return (
    <div className="oc">
      <div className="oc-sky" aria-hidden="true">
        <i className="oc-aura oc-aura--a" />
        <i className="oc-aura oc-aura--b" />
        <i className="oc-aura oc-aura--c" />
        <i className="oc-stars" />
        <i className="oc-ring" />
      </div>

      <aside className="oc-rail">
        <Link to="/admin" className="oc-brand" aria-label="CREW owner console">
          <span className="logo-mark oc-logo" aria-hidden="true" />
          <span className="oc-brand-word">Owner console</span>
        </Link>
        <nav aria-label="Owner console">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={"end" in item}
              className="oc-nav-link"
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="oc-rail-foot">
          <span
            className={`oc-source source-${query.data?.source ?? (API_MODE ? "api" : "demo")}`}
          >
            <i aria-hidden="true" />
            {query.data?.source === "api"
              ? "Live store data"
              : "Local demo data"}
          </span>
          <Link to="/" className="oc-back">
            <Icon name="back" />
            Back to the store
          </Link>
        </div>
      </aside>

      <div className="oc-main">
        <header className="oc-top">
          <div className="oc-title">
            <p className="oc-kicker">CREW · {here.label}</p>
            <h1 key={here.title}>{here.title}</h1>
          </div>
          {!isSystem && (
            <div className="oc-controls">
              <div className="oc-seg" role="group" aria-label="Date range">
                {RANGES.map((days) => (
                  <button
                    key={days}
                    type="button"
                    aria-pressed={rangeDays === days}
                    onClick={() => setRangeDays(days)}
                  >
                    {days}D
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="oc-button"
                onClick={refresh}
                disabled={query.isFetching}
              >
                <span
                  className={`oc-refresh-dot${query.isFetching ? " is-spinning" : ""}`}
                  aria-hidden="true"
                />
                {query.isFetching ? "Refreshing…" : "Refresh"}
              </button>
            </div>
          )}
        </header>

        <main className="oc-view" key={location.pathname}>
          {isSystem ? (
            <Suspense fallback={<Waiting label="Checking services…" />}>
              <Outlet context={context} />
            </Suspense>
          ) : query.isPending ? (
            <Waiting label="Reading the store’s signals…" />
          ) : query.isError ? (
            <section className="oc-panel oc-error" role="alert">
              <p className="oc-kicker">Data unavailable</p>
              <h2>The console couldn’t reach the store’s numbers.</h2>
              <p>
                {query.error instanceof Error
                  ? query.error.message
                  : "The admin service could not be loaded."}
              </p>
              <button
                type="button"
                className="oc-button oc-button--gold"
                onClick={refresh}
              >
                Try again
              </button>
            </section>
          ) : (
            <Outlet context={context} />
          )}
        </main>
      </div>
    </div>
  );
}

/** /admin/* — the owner console, in CREW's own design. */
export default function AdminConsole() {
  return (
    <Gate>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<OverviewView />} />
          <Route path="orders" element={<OrdersView />} />
          <Route path="products" element={<ProductsView />} />
          <Route path="audience" element={<AudienceView />} />
          <Route path="growth" element={<GrowthView />} />
          <Route path="system" element={<SystemPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </Gate>
  );
}
