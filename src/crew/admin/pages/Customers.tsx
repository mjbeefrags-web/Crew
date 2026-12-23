import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AdminCustomer } from "../../../domain/admin";
import { isPaid } from "../../../services/adminAnalytics";
import { useAuthStore } from "../../../state/authStore";
import {
  useCan,
  useChange,
  useCustomers,
  useOrders,
  useSubscribers,
} from "../data";
import { count, day, downloadCsv, money, orderRef, plural } from "../format";
import {
  Block,
  Choice,
  Confirm,
  Drawer,
  Empty,
  Field,
  Figure,
  Figures,
  PageHead,
  Pager,
  Status,
  Table,
  Tag,
} from "../kit";
import { fullName, isCrew, roleName } from "../people";
import { adminService } from "../service";
import { useConsoleStore } from "../store";

function CustomerDrawer({
  customer,
  onClose,
}: {
  customer: AdminCustomer;
  onClose: () => void;
}) {
  const can = useCan();
  const self = useAuthStore((state) => state.user?.id) === customer.id;
  const name = fullName(customer) || customer.email;
  // The API matches part of an email, so keep only this person's own orders.
  const orders = useOrders({ email: customer.email, pageSize: 100 });
  const mine = orders.data?.items.filter(
    (order) => order.email.toLowerCase() === customer.email.toLowerCase(),
  );
  const paid = mine?.filter(isPaid) ?? [];
  const access = useChange(
    (active: boolean) => adminService.setCustomerActive(customer.id, active),
    (active) =>
      active ? `${name} can log in again.` : `${name} can’t log in any more.`,
  );
  return (
    <Drawer
      title={name}
      note={
        <>
          <a href={`mailto:${customer.email}`}>{customer.email}</a>
          {isCrew(customer) && `. ${roleName(customer.role)}`}
        </>
      }
      onClose={onClose}
    >
      {!customer.isActive && (
        <p className="oc-notice" role="note">
          This account is blocked and can’t log in.
        </p>
      )}
      {can("orders.view") && (
        <Block query={orders} rows={5}>
          {() => (
            <>
              <Figures label="Orders from this customer">
                <Figure label="Orders" value={count(mine?.length ?? 0)} />
                <Figure
                  label="Paid so far"
                  value={money(
                    paid.reduce((sum, order) => sum + order.totalMinor, 0),
                  )}
                  note={plural(paid.length, "paid order")}
                />
              </Figures>
              <section className="oc-block" aria-label="Orders">
                <h3>Orders</h3>
                {mine?.length ? (
                  <ul className="oc-plainlist">
                    {mine.slice(0, 20).map((order) => (
                      <li key={order.id}>
                        <Link
                          to={`/admin/orders?order=${encodeURIComponent(order.id)}`}
                        >
                          {orderRef(order.id)}
                        </Link>
                        <Status status={order.status} />
                        <small>
                          {day(order.createdAt)}, {money(order.totalMinor)}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="oc-quiet">No orders with this email yet.</p>
                )}
              </section>
            </>
          )}
        </Block>
      )}
      {can("customers.account_status") && !self && (
        <section className="oc-block" aria-label="Access">
          <h3>Access</h3>
          {customer.isActive ? (
            <Confirm
              ask="Block this account"
              title={`Block ${name}?`}
              confirm="Block account"
              busy={access.isPending}
              onConfirm={() => access.mutate(false)}
            >
              They won’t be able to log in. Their orders stay, and you can undo
              this here.
            </Confirm>
          ) : (
            <button
              type="button"
              className="oc-btn"
              disabled={access.isPending}
              onClick={() => access.mutate(true)}
            >
              Unblock this account
            </button>
          )}
        </section>
      )}
    </Drawer>
  );
}

function Newsletter() {
  const [page, setPage] = useState(1);
  const list = useSubscribers(page);
  const notify = useConsoleStore((state) => state.notify);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const rows: (string | number)[][] = [["Email", "Joined"]];
      for (let next = 1; next <= 200; next += 1) {
        const body = await adminService.subscribers(next);
        rows.push(...body.items.map((item) => [item.email, item.createdAt]));
        if (!body.items.length || rows.length > body.total) break;
      }
      downloadCsv("crew-newsletter.csv", rows);
      notify(
        "done",
        `Saved ${plural(rows.length - 1, "address", "addresses")}.`,
      );
    } catch (error) {
      notify(
        "failed",
        error instanceof Error ? error.message : "The export didn’t finish.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Block query={list} rows={6}>
      {(subscribers) => (
        <>
          <div className="oc-filters">
            <p className="oc-quiet">
              {plural(subscribers.total, "person", "people")} signed up for the
              newsletter.
            </p>
            {subscribers.total > 0 && (
              <button
                type="button"
                className="oc-btn"
                disabled={busy}
                onClick={() => void save()}
              >
                {busy ? "Saving…" : "Export CSV"}
              </button>
            )}
          </div>
          <Table
            label="Newsletter"
            rows={subscribers.items}
            rowKey={(item) => item.id}
            empty={
              <Empty title="Nobody yet">
                Sign-ups from the shop’s footer appear here.
              </Empty>
            }
            columns={[
              { head: "Email", phone: "title", cell: (item) => item.email },
              {
                head: "Joined",
                cell: (item) => day(item.createdAt) || "Not recorded",
              },
            ]}
          />
          <Pager
            page={subscribers.page}
            pageSize={subscribers.pageSize}
            total={subscribers.total}
            busy={list.isFetching}
            noun="address"
            onPage={setPage}
          />
        </>
      )}
    </Block>
  );
}

const PAGE_SIZE = 25;

export default function Customers() {
  const [params, setParams] = useSearchParams();
  const customers = useCustomers();
  const [words, setWords] = useState("");
  const [page, setPage] = useState(1);
  const view = params.get("view") ?? "customers";
  const everyone = useMemo(() => customers.data?.items ?? [], [customers.data]);
  const open = everyone.find((item) => item.id === params.get("customer"));
  const shown = everyone.filter(
    (customer) =>
      (view === "blocked" ? !customer.isActive : !isCrew(customer)) &&
      `${fullName(customer)} ${customer.email}`
        .toLowerCase()
        .includes(words.trim().toLowerCase()),
  );
  const put = (key: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  const total = customers.data?.total ?? 0;
  const current = Math.min(page, Math.ceil(shown.length / PAGE_SIZE) || 1);

  return (
    <>
      <PageHead
        title="Customers"
        note={
          customers.data &&
          `${plural(total, "account")} in all, crew included${
            total > everyone.length
              ? `. Showing the newest ${count(everyone.length)}`
              : ""
          }`
        }
      />
      <Choice
        label="Show"
        value={view}
        onChange={(value) => {
          setPage(1);
          put("view", value === "customers" ? "" : value);
        }}
        options={[
          {
            value: "customers",
            name: "Customers",
            count: everyone.filter((item) => !isCrew(item)).length,
          },
          {
            value: "blocked",
            name: "Blocked",
            count: everyone.filter((item) => !item.isActive).length,
          },
          { value: "newsletter", name: "Newsletter" },
        ]}
      />
      {view === "newsletter" ? (
        <Newsletter />
      ) : (
        <>
          <div className="oc-filters">
            <Field label="Name or email">
              <input
                type="search"
                value={words}
                autoComplete="off"
                onChange={(event) => {
                  setWords(event.target.value);
                  setPage(1);
                }}
              />
            </Field>
          </div>
          <Block query={customers} rows={8}>
            {() => (
              <>
                <Table
                  label="Customers, newest first"
                  rows={shown.slice(
                    (current - 1) * PAGE_SIZE,
                    current * PAGE_SIZE,
                  )}
                  rowKey={(item) => item.id}
                  selected={open?.id}
                  empty={
                    <Empty
                      title={
                        words
                          ? "Nobody matches"
                          : view === "blocked"
                            ? "No blocked accounts"
                            : "No customers yet"
                      }
                    >
                      {words
                        ? "Try part of the name or the email."
                        : view === "blocked"
                          ? "Accounts you block show here."
                          : "Accounts appear when shoppers sign up. Guests’ orders are under Orders."}
                    </Empty>
                  }
                  columns={[
                    {
                      head: "Name",
                      phone: "title",
                      cell: (item) => (
                        <button
                          type="button"
                          className="oc-ref"
                          onClick={() => put("customer", item.id)}
                        >
                          {fullName(item) || "No name"}
                        </button>
                      ),
                    },
                    {
                      head: "Email",
                      cell: (item) => (
                        <span className="oc-clip">{item.email}</span>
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
                  ]}
                />
                <Pager
                  page={current}
                  pageSize={PAGE_SIZE}
                  total={shown.length}
                  noun="customer"
                  onPage={setPage}
                />
              </>
            )}
          </Block>
        </>
      )}
      {open && (
        <CustomerDrawer
          key={open.id}
          customer={open}
          onClose={() => put("customer", "")}
        />
      )}
    </>
  );
}
