import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { AdminTip } from "../../../domain/admin";
import { useAuthStore } from "../../../state/authStore";
import { computeTips } from "../../../services/adminAnalytics";
import { TimeChart } from "../charts";
import {
  useAttention,
  useCan,
  useLive,
  useMessages,
  useOpenOrders,
  useOrderWindow,
  useSales,
  useStock,
  useUnread,
} from "../data";
import { change, count, day, displayName, money, plural } from "../format";
import { Icon, type IconName } from "../icons";
import {
  AllClear,
  Block,
  Figure,
  Figures,
  GoLink,
  Moon,
  PageHead,
  Panel,
  PiecePhoto,
  Ranked,
} from "../kit";
import { OrderTable } from "../OrderTable";
import { cashToConfirm, missingCourier, STEPS } from "../orders";
import { useConsoleStore } from "../store";

const DAY_MS = 86_400_000;
const compactMoney = (minor: number) =>
  `${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(minor / 100)}`;

/** The order pipeline as phases of the moon: how much sits at each step. */
function Phases() {
  const open = useOpenOrders();
  const range = useConsoleStore((state) => state.range);
  const { query } = useSales(range);
  const since = Date.now() - range * DAY_MS;
  const delivered = query.data
    ? query.data.orders
        .filter((o) => o.status === "delivered")
        .filter((o) => Date.parse(o.createdAt) >= since).length
    : undefined;
  return (
    <section className="oc-phases" aria-labelledby="oc-phases">
      <h2 id="oc-phases" className="visually-hidden">
        Orders by step
      </h2>
      <Block query={open} rows={1}>
        {(page) => (
          <ol>
            {STEPS.map((step) => {
              const number =
                step.key === "delivered"
                  ? delivered
                  : page.items.filter((order) =>
                      (step.statuses as readonly string[]).includes(
                        order.status,
                      ),
                    ).length;
              return (
                <li key={step.key}>
                  <Link to={`/admin/orders?status=${step.key}`}>
                    <Moon status={step.statuses[step.statuses.length - 1]} />
                    <strong>
                      {number === undefined ? "–" : count(number)}
                    </strong>
                    <span>
                      {step.name}
                      {step.key === "delivered" && (
                        <small>placed in the last {range} days</small>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </Block>
    </section>
  );
}

type Job = { icon: IconName; title: string; detail: string; to: string };

/** What a person has to do next, most urgent first. */
function useJobs(): Job[] {
  const range = useConsoleStore((state) => state.range);
  const open = useOpenOrders().data?.items;
  const recent = useOrderWindow(range).data;
  const messages = useMessages().data?.items;
  const { stock } = useStock();
  return useMemo(() => {
    const jobs: Job[] = [];
    const placed =
      open?.filter((o) =>
        ["pending_payment", "confirmed"].includes(o.status),
      ) ?? [];
    const packing = open?.filter((o) => o.status === "processing") ?? [];
    const cash = recent?.orders.filter(cashToConfirm) ?? [];
    const untracked = open?.filter(missingCourier) ?? [];
    const week = Date.now() - 7 * DAY_MS;
    const letters =
      messages?.filter((m) => Date.parse(m.createdAt) >= week) ?? [];
    if (placed.length) {
      const oldest = placed.reduce((a, b) =>
        a.createdAt < b.createdAt ? a : b,
      );
      jobs.push({
        icon: "orders",
        title: `Pack ${plural(placed.length, "new order")}`,
        detail: `Oldest from ${day(oldest.createdAt)}`,
        to: "/admin/orders?status=placed",
      });
    }
    if (packing.length)
      jobs.push({
        icon: "shipping",
        title: `Hand ${plural(packing.length, "packed order")} to Bosta`,
        detail: "Mark each one as sent when the courier takes it",
        to: "/admin/shipping",
      });
    if (untracked.length)
      jobs.push({
        icon: "alert",
        title: `Check ${plural(untracked.length, "order")} with no Bosta number`,
        detail: "Packed or sent, but no tracking came back",
        to: "/admin/shipping",
      });
    if (cash.length)
      jobs.push({
        icon: "done",
        title: `Confirm cash for ${plural(cash.length, "order")}`,
        detail: `${money(cash.reduce((sum, o) => sum + o.totalMinor, 0))} delivered and not confirmed`,
        to: "/admin/shipping",
      });
    if (letters.length)
      jobs.push({
        icon: "inbox",
        title: `Read ${plural(letters.length, "message")}`,
        detail: "Sent in the last 7 days",
        to: "/admin/inbox",
      });
    if (stock?.out.length)
      jobs.push({
        icon: "inventory",
        title: `Restock ${plural(stock.out.length, "sold-out size")}`,
        detail: `${count(stock.low.length)} more are running low`,
        to: "/admin/inventory?show=out",
      });
    return jobs;
  }, [open, recent, messages, stock]);
}

export function Tips({ tips }: { tips: AdminTip[] }) {
  const unread = useUnread();
  if (!tips.length)
    return <AllClear {...unread}>Nothing stands out in this period.</AllClear>;
  return (
    <ul className="oc-tips">
      {tips.map((tip) => (
        <li key={tip.title}>
          <Icon name={tip.tone === "good" ? "done" : "alert"} />
          <div>
            <strong>{tip.title}</strong>
            <p>{tip.body}</p>
            {tip.to && <GoLink to={tip.to}>Look into it</GoLink>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Command() {
  const can = useCan();
  const range = useConsoleStore((state) => state.range);
  const user = useAuthStore((state) => state.user);
  const { query, sales, partial } = useSales(range);
  const { stock } = useStock();
  const attention = useAttention(range);
  const live = useLive();
  const jobs = useJobs();
  const unread = useUnread();
  const tips = useMemo(
    () => computeTips({ sales, stock, attention: attention.data }),
    [sales, stock, attention.data],
  );
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const sells = can("orders.view");

  return (
    <>
      <PageHead
        title="Command center"
        note={user?.first_name ? `${user.first_name}, it’s ${today}.` : today}
        range={sells}
      />
      {sells && <Phases />}

      <div className="oc-split">
        <Panel title="Needs you" className="oc-needs">
          {jobs.length ? (
            <ul className="oc-jobs">
              {jobs.map((job) => (
                <li key={job.title}>
                  <Link to={job.to}>
                    <Icon name={job.icon} />
                    <span>
                      <strong>{job.title}</strong>
                      <small>{job.detail}</small>
                    </span>
                    <Icon name="next" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {(!jobs.length || unread.missing) && (
            <AllClear {...unread}>
              All caught up. New orders and messages show here.
            </AllClear>
          )}
        </Panel>

        {sells && (
          <Panel
            title={`Revenue, last ${range} days`}
            note={
              partial ??
              `Paid orders only: cash collected or payment received. Compared with the ${range} days before.`
            }
            action={
              can("analytics.view") && (
                <GoLink to="/admin/analytics">Analytics</GoLink>
              )
            }
          >
            <Block query={query} rows={5}>
              {() =>
                sales && (
                  <>
                    <Figures label="Sales in this period">
                      <Figure
                        label="Revenue"
                        value={money(sales.now.revenueMinor)}
                        change={change(
                          sales.now.revenueMinor,
                          sales.previous.revenueMinor,
                        )}
                        note={`from ${money(sales.previous.revenueMinor)}`}
                      />
                      <Figure
                        label="Orders placed"
                        value={count(sales.now.orders)}
                        change={change(sales.now.orders, sales.previous.orders)}
                        note={`from ${count(sales.previous.orders)}`}
                      />
                      <Figure
                        label="Cash still to come"
                        value={money(sales.now.awaitingCashMinor)}
                        note={plural(sales.now.awaitingCash, "order")}
                      />
                    </Figures>
                    <TimeChart
                      name={`Revenue per day, last ${range} days`}
                      points={sales.trend.map((point) => ({
                        key: point.date,
                        label: point.label,
                        value: point.revenueMinor,
                      }))}
                      format={money}
                      axis={compactMoney}
                    />
                  </>
                )
              }
            </Block>
          </Panel>
        )}
      </div>

      {sells && (
        <Panel
          title="Latest orders"
          action={<GoLink to="/admin/orders">All orders</GoLink>}
        >
          <Block query={query} rows={5}>
            {(window) => <OrderTable orders={window.orders.slice(0, 6)} />}
          </Block>
        </Panel>
      )}

      <div className="oc-thirds">
        {sells && (
          <Panel title="Best sellers" note={`Paid orders, last ${range} days`}>
            <Block query={query} rows={4}>
              {() => (
                <Ranked
                  empty="No paid orders in this period yet."
                  rows={(sales?.products ?? []).slice(0, 5).map((row) => ({
                    key: row.key,
                    name: displayName(row.label),
                    value: row.units,
                    text: plural(row.units, "piece"),
                    photo: <PiecePhoto slug={row.key} />,
                  }))}
                />
              )}
            </Block>
          </Panel>
        )}
        {(sells || can("inventory.view")) && (
          <Panel title="Worth a look">
            <Tips tips={tips.slice(0, 4)} />
          </Panel>
        )}
        {can("analytics.view") && (
          <Panel title="In the shop now" note="Refreshes every minute">
            <Block query={live} rows={3}>
              {(now) => (
                <Figures label="Shop activity now">
                  <Figure
                    label="Active in the last 5 minutes"
                    value={count(now.activeUsers)}
                  />
                  <Figure
                    label="Actions in the last hour"
                    value={count(now.eventsLast1h)}
                  />
                </Figures>
              )}
            </Block>
          </Panel>
        )}
      </div>
    </>
  );
}
