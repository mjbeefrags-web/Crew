import { useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { API_MODE } from "../../../config/runtime";
import type { AdminAuditEntry, AdminCustomer } from "../../../domain/admin";
import { useAuthStore } from "../../../state/authStore";
import {
  useAudit,
  useCan,
  useChange,
  useCustomers,
  useProducts,
  useSystem,
} from "../data";
import { ago, count, dayTime, displayName, orderRef } from "../format";
import {
  Block,
  Drawer,
  Empty,
  Field,
  PageHead,
  Pager,
  Panel,
  Table,
  Tag,
} from "../kit";
import { statusName } from "../orders";
import { fullName, isCrew, roleKey, roleName, ROLES } from "../people";
import { adminService } from "../service";
import { Tabs } from "../Tabs";

const TABS = [
  { key: "team", name: "Team", needs: "roles.manage" },
  { key: "activity", name: "Activity", needs: "audit.view" },
  { key: "system", name: "System", needs: "ops.view" },
] as const;

function RoleDialog({
  person,
  onClose,
}: {
  person: AdminCustomer;
  onClose: () => void;
}) {
  const can = useCan();
  const current = roleKey(person.role);
  const [role, setRole] = useState(current);
  const name = fullName(person) || person.email;
  const save = useChange<void>(
    () => adminService.setCustomerRole(person.id, role),
    () => `${name} is now ${roleName(role).toLowerCase()}.`,
  );
  const allowed = Object.entries(ROLES).filter(
    ([key]) => key !== "owner" || can("roles.assign_owner") || key === current,
  );
  return (
    <Drawer
      kind="dialog"
      title={`Role for ${name}`}
      note={person.email}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="oc-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="submit"
            form="oc-role"
            className="oc-btn oc-btn--go"
            disabled={role === current || save.isPending}
          >
            {save.isPending
              ? "Saving…"
              : `Make ${roleName(role).toLowerCase()}`}
          </button>
        </>
      }
    >
      <form
        id="oc-role"
        className="oc-roles"
        onSubmit={(event) => {
          event.preventDefault();
          if (role !== current) save.mutate(undefined, { onSuccess: onClose });
        }}
      >
        <fieldset>
          <legend className="visually-hidden">Role</legend>
          {allowed.map(([key, item]) => (
            <label key={key}>
              <input
                type="radio"
                name="role"
                value={key}
                checked={role === key}
                onChange={() => setRole(key)}
              />
              <span>
                {item.name}
                <small>{item.does}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {role === "customer" && current !== "customer" && (
          <p className="oc-problem" role="alert">
            {name} loses the console at once. The shop account stays.
          </p>
        )}
      </form>
    </Drawer>
  );
}

function Team() {
  const customers = useCustomers();
  const self = useAuthStore((state) => state.user?.id);
  const [words, setWords] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const everyone = customers.data?.items ?? [];
  const crew = everyone.filter(isCrew);
  const person = everyone.find((item) => item.id === picked);
  const typed = words.trim().toLowerCase();
  const found =
    typed.length > 1
      ? everyone
          .filter(
            (item) =>
              !isCrew(item) &&
              `${fullName(item)} ${item.email}`.toLowerCase().includes(typed),
          )
          .slice(0, 5)
      : [];
  return (
    <>
      <Panel
        title="The crew"
        note="Everyone who can open this console, and what for."
      >
        <Block query={customers} rows={4}>
          {() => (
            <Table
              label="The crew"
              rows={crew}
              rowKey={(item) => item.id}
              empty={<Empty title="No crew accounts" />}
              columns={[
                {
                  head: "Name",
                  phone: "title",
                  cell: (item) => (
                    <>
                      {fullName(item) || "No name"}
                      {item.id === self && " (you)"}
                    </>
                  ),
                },
                {
                  head: "Email",
                  cell: (item) => <span className="oc-clip">{item.email}</span>,
                },
                {
                  head: "Role",
                  cell: (item) => (
                    <span className="oc-stacked">
                      {roleName(item.role)}
                      <small>{ROLES[roleKey(item.role)]?.does}</small>
                    </span>
                  ),
                },
                {
                  head: "Access",
                  cell: (item) =>
                    item.isActive ? (
                      "Can log in"
                    ) : (
                      <Tag tone="bad">Blocked</Tag>
                    ),
                },
                {
                  head: "Change",
                  cell: (item) =>
                    item.id === self ? (
                      <span className="oc-quiet">Ask another owner</span>
                    ) : (
                      <button
                        type="button"
                        className="oc-btn"
                        aria-label={`Change role of ${item.email}`}
                        onClick={() => setPicked(item.id)}
                      >
                        Change role
                      </button>
                    ),
                },
              ]}
            />
          )}
        </Block>
      </Panel>
      <Panel
        title="Add someone"
        note="They sign up in the shop first. Then find them here and give them a role."
      >
        <div className="oc-filters">
          <Field label="Name or email">
            <input
              type="search"
              value={words}
              autoComplete="off"
              onChange={(event) => setWords(event.target.value)}
            />
          </Field>
        </div>
        {typed.length > 1 &&
          (found.length ? (
            <ul className="oc-plainlist">
              {found.map((item) => (
                <li key={item.id}>
                  <strong>{fullName(item) || "No name"}</strong>
                  <small>{item.email}</small>
                  <button
                    type="button"
                    className="oc-btn"
                    aria-label={`Give ${item.email} a role`}
                    onClick={() => setPicked(item.id)}
                  >
                    Give a role
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="oc-quiet" role="status">
              No customer account matches.
            </p>
          ))}
      </Panel>
      {person && (
        <RoleDialog
          key={person.id}
          person={person}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}

/** One log line in words. Unknown actions show as the API wrote them. */
export function describe(
  entry: AdminAuditEntry,
  names: {
    person: (id: string) => string;
    piece: (id: string) => string;
    variant: (id: string) => string;
  },
): string {
  const meta = entry.metadata;
  const id = entry.resourceId;
  switch (entry.action) {
    case "order.status":
      return `Order ${orderRef(id)}: ${statusName(String(meta.status_after ?? "")).toLowerCase()}`;
    case "payment.collected":
      return `Cash confirmed for order ${orderRef(String(meta.order_id ?? id))}`;
    case "inventory.adjust": {
      const by = Number(meta.delta) || 0;
      return `Stock ${by > 0 ? "+" : "−"}${Math.abs(by)} for ${names.variant(id)}${
        meta.reason ? `: ${String(meta.reason)}` : ""
      }`;
    }
    case "product.create":
      return `New piece: ${names.piece(id)}`;
    case "product.update":
      return `Edited ${names.piece(id)}`;
    case "product.archive":
      return `Archived ${names.piece(id)}`;
    case "category.create":
      return `New category: ${String(meta.slug ?? id)}`;
    case "collection.create":
      return `New collection: ${String(meta.slug ?? id)}`;
    case "upload.create":
      return "Uploaded a photo";
    case "customer.account_status":
      return `${meta.is_active_after ? "Unblocked" : "Blocked"} ${names.person(id)}`;
    case "role.assign":
      return `Made ${names.person(id)} ${roleName(String(meta.role_after ?? "")).toLowerCase()}`;
    case "auth.login":
    case "auth.oauth_login":
      return "Logged in";
    case "auth.login_failed":
      return "Failed login";
    case "auth.password_reset_requested":
      return "Asked for a password reset";
    case "auth.password_reset":
      return "Reset a password";
    case "authorization.denied":
      return "Tried something their role doesn’t allow";
    default:
      return `${entry.action.replace(/[._]/g, " ")} ${id}`.trim();
  }
}

const LOG_PAGE = 50;

function Activity() {
  const [page, setPage] = useState(1);
  const audit = useAudit(page, LOG_PAGE);
  const customers = useCustomers();
  const products = useProducts();
  const person = (id: string) => {
    const found = customers.data?.items.find((item) => item.id === id);
    return found ? fullName(found) || found.email : "an account";
  };
  const piece = (id: string) => {
    const found = products.data?.find((item) => item.id === id);
    return found ? displayName(found.name) : "a piece";
  };
  const variant = (id: string) => {
    const found = products.data
      ?.flatMap((item) => item.variants)
      .find((item) => item.id === id);
    return found
      ? `${displayName(found.productName)}, ${found.color} ${found.size}`
      : "a size";
  };
  return (
    <Panel
      title="Activity"
      note="What the crew changed, and who logged in. Newest first."
    >
      <Block query={audit} rows={8}>
        {(log) => (
          <>
            <Table
              label="Activity log"
              rows={log.items}
              rowKey={(entry) => entry.id}
              empty={
                <Empty title="Nothing logged yet">
                  Changes made in the console are recorded here.
                </Empty>
              }
              columns={[
                {
                  head: "What",
                  phone: "title",
                  cell: (entry) => describe(entry, { person, piece, variant }),
                },
                {
                  head: "Who",
                  phone: "start",
                  cell: (entry) =>
                    entry.actorId ? (
                      <span className="oc-stacked">
                        {person(entry.actorId)}
                        <small>{roleName(entry.actorRole)}</small>
                      </span>
                    ) : (
                      roleName(entry.actorRole || "Unknown")
                    ),
                },
                {
                  head: "When",
                  phone: "end",
                  cell: (entry) => dayTime(entry.createdAt),
                },
                {
                  head: "Result",
                  phone: "line",
                  cell: (entry) =>
                    entry.outcome === "success" ? (
                      "Done"
                    ) : (
                      <Tag tone="bad">{entry.outcome || "Unknown"}</Tag>
                    ),
                },
              ]}
            />
            <Pager
              page={log.page}
              pageSize={LOG_PAGE}
              total={log.total}
              busy={audit.isFetching}
              noun="entry"
              onPage={setPage}
            />
          </>
        )}
      </Block>
    </Panel>
  );
}

const STATE_NAME: Record<string, string> = {
  healthy: "Working",
  inline: "Working",
  draining: "Restarting",
  degraded: "Working in part",
  unavailable: "Down",
  not_configured: "Not set up",
};

function System() {
  const system = useSystem();
  if (!API_MODE)
    return (
      <Empty title="Nothing to check in the demo">
        Connected to the live API, this page shows the database, cache, mail and
        payments, and any setup warnings.
      </Empty>
    );
  return (
    <Block query={system} rows={6}>
      {(status) => (
        <>
          <Panel
            title="Services"
            note={`${status.environment}, checked ${ago(status.checkedAt)}. Refreshes every minute.`}
          >
            <ul className="oc-services">
              {Object.entries(status.services).map(([name, service]) => (
                <li key={name} data-state={service.status}>
                  <strong>{displayName(name.replaceAll("_", " "))}</strong>
                  <span>
                    {STATE_NAME[service.status] ??
                      service.status.replaceAll("_", " ")}
                  </span>
                  {service.mode && (
                    <small>{service.mode.replaceAll("_", " ")}</small>
                  )}
                </li>
              ))}
            </ul>
            <p className="oc-quiet">
              Bosta isn’t part of this check. Its state shows on each order.
            </p>
          </Panel>
          <Panel
            title={
              status.warnings.length
                ? `Setup warnings (${count(status.warnings.length)})`
                : "No setup warnings"
            }
          >
            {status.warnings.length ? (
              <ul className="oc-plainlist">
                {status.warnings.map((warning) => (
                  <li key={warning.code}>
                    <strong>{warning.message}</strong>
                    <small>{warning.code}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="oc-quiet">
                Everything is set up the way the API expects.
              </p>
            )}
          </Panel>
        </>
      )}
    </Block>
  );
}

const VIEWS = { team: Team, activity: Activity, system: System };

export default function Settings() {
  const can = useCan();
  const { tab } = useParams();
  const allowed = TABS.filter((item) => can(item.needs));
  const first = allowed[0]?.key;
  const here = tab ?? first;
  if (!here || !allowed.some((item) => item.key === here))
    return first && tab ? <Navigate to="/admin/settings" replace /> : null;
  const View = VIEWS[here as keyof typeof VIEWS];
  return (
    <>
      <PageHead title="Settings" />
      <Tabs label="Settings" base="/admin/settings" tabs={allowed} />
      <View />
    </>
  );
}
