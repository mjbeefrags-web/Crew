import { useState } from "react";
import { Link } from "react-router-dom";
import type { AdminData, BreakdownRow, MetricRange } from "../../domain/admin";
import { formatMoneyMinor, formatPercent } from "../../utils/formatMoneyMinor";
import { useConsole, type ConsoleContext } from "./AdminConsole";
import { AiAdvisor } from "./parts/AiAdvisor";
import { BarChart, displayName } from "./parts/BarChart";
import { BusinessMetrics } from "./parts/BusinessMetrics";
import { OrderExplorer } from "./parts/OrderExplorer";
import { ProductManager } from "./parts/ProductManager";
import { TimeSeriesChart } from "./parts/TimeSeriesChart";
import { Donut, Kpi, Panel, Spark, useCountUp } from "./ui";

type ChartMetric = "revenueMinor" | "orders" | "units";

function shortDate(iso: string) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : "—";
}

const count = (value: number) => Math.round(value).toLocaleString("en-US");
const statusLabel = (status: string) => status.replaceAll("_", " ");

/** Views only render once the shell has data; this narrows the type. */
function useData(): ConsoleContext {
  const context = useConsole();
  if (!context) throw new Error("Console data missing");
  return context;
}

function exportOrders(data: AdminData, rangeDays: MetricRange) {
  const header = [
    "id",
    "created_at",
    "email",
    "status",
    "payment_status",
    "items",
    "subtotal_minor",
    "delivery_minor",
    "total_minor",
    "currency",
  ];
  const rows = data.orders.map((order) => [
    order.id,
    order.createdAt,
    order.email,
    order.status,
    order.paymentStatus,
    order.items.reduce((sum, item) => sum + item.quantity, 0),
    order.subtotalMinor,
    order.deliveryMinor,
    order.totalMinor,
    order.currency,
  ]);
  const csv = [header, ...rows]
    .map((row) =>
      row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `crewww-orders-${rangeDays}d.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

const asCount = (rows: BreakdownRow[]) =>
  rows.map((row) => ({
    key: row.key,
    label: statusLabel(row.label),
    value: row.count,
  }));

function Insights({ list }: { list: ConsoleContext["metrics"]["insights"] }) {
  return (
    <div className="oc-insights">
      {list.length ? (
        list.slice(0, 3).map((insight, index) => (
          <article
            key={insight.title}
            className={`oc-insight tone-${insight.tone}`}
            style={{ "--i": index } as React.CSSProperties}
          >
            <span>
              {insight.tone === "good"
                ? "Good signal"
                : insight.tone === "watch"
                  ? "Watch"
                  : "Act"}
            </span>
            <h3>{insight.title}</h3>
            <p>{insight.body}</p>
          </article>
        ))
      ) : (
        <p className="admin-empty-chart">
          No signals yet. The brief fills in as orders and visits arrive.
        </p>
      )}
    </div>
  );
}

/* ─── Overview ─────────────────────────────────────────────────────────── */

function Pulse() {
  const { metrics, data, currency, rangeDays } = useData();
  const revenue = useCountUp(metrics.kpis.revenueMinor, 1200);
  const live = data.live?.activeUsers ?? 0;
  return (
    <div className="oc-hero">
      <section className="oc-pulse" aria-label="Paid revenue">
        <div className="oc-pulse-ring" aria-hidden="true">
          <i />
          <i />
          <span className="oc-pulse-moon" />
        </div>
        <div className="oc-pulse-copy">
          <p className="oc-kicker">Paid revenue · last {rangeDays} days</p>
          <strong aria-hidden="true">
            {formatMoneyMinor(revenue, currency)}
          </strong>
          <strong className="visually-hidden">
            {formatMoneyMinor(metrics.kpis.revenueMinor, currency)}
          </strong>
          <p>
            {metrics.kpis.paidOrders} paid of {metrics.kpis.orders} orders ·{" "}
            {metrics.kpis.units} pieces out the door
          </p>
          <Spark values={metrics.trend.map((point) => point.revenueMinor)} />
        </div>
      </section>
      <section className="oc-beacon" aria-label="Live visitors">
        <span
          className={`oc-beacon-dot${live ? " is-live" : ""}`}
          aria-hidden="true"
        />
        <p className="oc-kicker">On the site right now</p>
        <strong>{live}</strong>
        <p>
          {data.live?.eventsLast5m ?? 0} actions in 5 min ·{" "}
          {data.live?.eventsLast1h ?? 0} this hour
        </p>
        {data.live?.topProductsNow?.[0] && (
          <p className="oc-beacon-hot">
            Most looked at:{" "}
            <b>{data.live.topProductsNow[0].slug.replaceAll("-", " ")}</b>
          </p>
        )}
      </section>
    </div>
  );
}

export function OverviewView() {
  const { data, metrics, rangeDays, currency } = useData();
  const [chartMetric, setChartMetric] = useState<ChartMetric>("revenueMinor");
  const money = (minor: number) => formatMoneyMinor(minor, currency);
  const k = metrics.kpis;

  return (
    <>
      <Pulse />

      <section className="oc-kpis" aria-label="Key numbers">
        <Kpi
          index={0}
          label="Net revenue"
          value={k.netRevenueMinor}
          format={money}
          note="Cancelled and refunded taken out"
          tone="good"
        />
        <Kpi
          index={1}
          label="Average order"
          value={k.aovMinor}
          format={money}
          note="Paid revenue per paid order"
        />
        <Kpi
          index={2}
          label="Units sold"
          value={k.units}
          format={count}
          note="Paid pieces"
        />
        <Kpi
          index={3}
          label="Customers"
          value={k.customers}
          format={count}
          note={`${k.repeatCustomers} came back for more`}
        />
        <Kpi
          index={4}
          label="Cart → order"
          value={k.conversionProxy * 100}
          format={(v) => `${Math.round(v)}%`}
          note={
            data.carts.length
              ? "Paid orders ÷ carts + orders"
              : "No cart data yet"
          }
          tone={
            k.conversionProxy < 0.35 && data.carts.length ? "watch" : "neutral"
          }
        />
        <Kpi
          index={5}
          label="Stock value"
          value={k.inventoryValueMinor}
          format={money}
          note={`${k.stockOnHand} pieces on hand`}
        />
        <Kpi
          index={6}
          label="Stock risk"
          value={k.lowStockSkus + k.outOfStockSkus}
          format={count}
          note={`${k.lowStockSkus} low · ${k.outOfStockSkus} sold out`}
          tone={k.lowStockSkus + k.outOfStockSkus ? "watch" : "neutral"}
        />
      </section>

      <div className="oc-grid oc-grid--main">
        <Panel
          index={0}
          className="oc-panel--wide"
          kicker="Trade"
          title={`The last ${rangeDays} days`}
          action={
            <div
              className="oc-seg oc-seg--small"
              role="group"
              aria-label="Chart metric"
            >
              {(
                [
                  ["revenueMinor", "Revenue"],
                  ["orders", "Orders"],
                  ["units", "Units"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={chartMetric === key}
                  onClick={() => setChartMetric(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <TimeSeriesChart
            key={`${chartMetric}-${rangeDays}`}
            points={metrics.trend}
            metric={chartMetric}
            currency={currency}
          />
        </Panel>
        <Panel index={1} kicker="Best sellers" title="What actually sold">
          <BarChart
            rows={metrics.products}
            format={(row) => money(row.revenueMinor)}
            emptyLabel="No paid sales in this range"
          />
        </Panel>
      </div>

      <div className="oc-grid oc-grid--three">
        <Panel index={2} kicker="Orders" title="Where they sit">
          <Donut
            rows={asCount(metrics.statuses)}
            format={count}
            label="orders"
          />
        </Panel>
        <Panel
          index={3}
          kicker="Owner brief"
          title="Worth deciding this week"
          className="oc-panel--span2"
        >
          <Insights list={metrics.insights} />
        </Panel>
      </div>

      <Panel
        index={4}
        kicker="Latest"
        title="Recent orders"
        action={
          <Link className="oc-button" to="/admin/orders">
            All orders
          </Link>
        }
      >
        <div className="oc-table">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Date</th>
                <th>Customer</th>
                <th>State</th>
                <th className="align-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {metrics.recentOrders.slice(0, 6).map((order) => (
                <tr key={order.id}>
                  <td className="mono">
                    {order.id.length > 16
                      ? order.id.slice(0, 8).toUpperCase()
                      : order.id}
                  </td>
                  <td>{shortDate(order.createdAt)}</td>
                  <td>{order.email}</td>
                  <td>
                    <span className={`admin-status status-${order.status}`}>
                      {statusLabel(order.status)}
                    </span>
                  </td>
                  <td className="align-right">
                    {formatMoneyMinor(order.totalMinor, currency)}
                  </td>
                </tr>
              ))}
              {!metrics.recentOrders.length && (
                <tr>
                  <td colSpan={5}>No orders in this range yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {data.limitations.length ? (
        <aside className="oc-note" aria-label="About this data">
          <strong>About this data</strong>
          <ul>
            {data.limitations.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </aside>
      ) : null}
    </>
  );
}

/* ─── Orders ───────────────────────────────────────────────────────────── */

export function OrdersView() {
  const { data, metrics, rangeDays, currency } = useData();
  // Same window as the other figures on the page.
  const since = Date.now() - rangeDays * 86_400_000;
  const inRange = data.orders.filter(
    (order) => Date.parse(order.createdAt) >= since,
  );
  const cancelled = inRange.filter((order) => order.status === "cancelled");
  const cancelledValue = cancelled.reduce(
    (sum, order) => sum + order.totalMinor,
    0,
  );
  const open = inRange.filter((order) =>
    ["confirmed", "pending_payment", "processing"].includes(order.status),
  ).length;
  const unpaid = inRange.filter(
    (order) => order.paymentStatus !== "paid" && order.status !== "cancelled",
  ).length;
  const money = (minor: number) => formatMoneyMinor(minor, currency);

  return (
    <>
      <section className="oc-kpis oc-kpis--four" aria-label="Order numbers">
        <Kpi
          index={0}
          label="Orders"
          value={metrics.kpis.orders}
          format={count}
          note={`Last ${rangeDays} days`}
        />
        <Kpi
          index={1}
          label="To fulfil"
          value={open}
          format={count}
          note="Confirmed or processing"
          tone={open ? "watch" : "neutral"}
        />
        <Kpi
          index={2}
          label="Cash to collect"
          value={unpaid}
          format={count}
          note="Not marked paid yet"
          tone={unpaid ? "watch" : "neutral"}
        />
        <Kpi
          index={3}
          label="Cancelled"
          value={cancelled.length}
          format={count}
          note={`${money(cancelledValue)} not taken`}
        />
      </section>

      <section
        className="oc-panel oc-panel--bare"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <div className="oc-toolbar">
          <button
            type="button"
            className="oc-button"
            onClick={() => exportOrders(data, rangeDays)}
          >
            Export orders CSV
          </button>
        </div>
        <OrderExplorer currency={currency} />
      </section>

      <div className="oc-grid oc-grid--two">
        <Panel index={1} kicker="Pipeline" title="Order states">
          <Donut
            rows={asCount(metrics.statuses)}
            format={count}
            label="orders"
          />
        </Panel>
        <Panel index={2} kicker="Returns" title="What came back">
          <p className="oc-plain">
            The store doesn’t have a returns flow yet, so returned pieces aren’t
            recorded. Cancellations are the closest signal:{" "}
            <b>{cancelled.length}</b> in this range, worth{" "}
            <b>{money(cancelledValue)}</b>.
          </p>
        </Panel>
      </div>
    </>
  );
}

/* ─── Products & stock ─────────────────────────────────────────────────── */

export function ProductsView() {
  const { data, metrics, currency, refresh } = useData();
  const k = metrics.kpis;
  const money = (minor: number) => formatMoneyMinor(minor, currency);
  return (
    <>
      <section className="oc-kpis oc-kpis--four" aria-label="Stock numbers">
        <Kpi
          index={0}
          label="Pieces on hand"
          value={k.stockOnHand}
          format={count}
          note={`Across ${data.products.length} products`}
        />
        <Kpi
          index={1}
          label="Stock value"
          value={k.inventoryValueMinor}
          format={money}
          note="At current prices"
        />
        <Kpi
          index={2}
          label="Running low"
          value={k.lowStockSkus}
          format={count}
          note="Sizes and colours"
          tone={k.lowStockSkus ? "watch" : "neutral"}
        />
        <Kpi
          index={3}
          label="Sold out"
          value={k.outOfStockSkus}
          format={count}
          note="Sizes and colours"
          tone={k.outOfStockSkus ? "watch" : "neutral"}
        />
      </section>

      <div className="oc-grid oc-grid--two">
        <Panel index={0} kicker="Stock" title="Variants to watch">
          <div className="oc-table">
            <table>
              <thead>
                <tr>
                  <th>Piece</th>
                  <th>Size</th>
                  <th>Colour</th>
                  <th className="align-right">Left</th>
                </tr>
              </thead>
              <tbody>
                {metrics.lowStock.map((variant) => (
                  <tr key={variant.id}>
                    <td>
                      <span className="oc-piece">
                        {displayName(variant.productName)}
                      </span>
                      <span className="oc-sku mono">{variant.sku}</span>
                    </td>
                    <td>{variant.size}</td>
                    <td>{variant.color}</td>
                    <td className="align-right">
                      <span
                        className={`oc-left${variant.stockQuantity ? "" : " is-out"}`}
                      >
                        {variant.stockQuantity}
                      </span>
                    </td>
                  </tr>
                ))}
                {!metrics.lowStock.length && (
                  <tr>
                    <td colSpan={4}>Nothing running low.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel index={1} kicker="Cash in stock" title="Where the money is held">
          <BarChart
            rows={metrics.inventoryByCollection}
            format={(row) => money(row.revenueMinor)}
          />
        </Panel>
      </div>

      <section
        className="oc-panel oc-panel--bare"
        style={{ "--i": 2 } as React.CSSProperties}
      >
        <ProductManager
          products={data.products}
          currency={currency}
          onChanged={refresh}
        />
      </section>
    </>
  );
}

/* ─── Customers & demand ───────────────────────────────────────────────── */

export function AudienceView() {
  const { data, metrics, currency } = useData();
  const money = (minor: number) => formatMoneyMinor(minor, currency);
  const series = (pick: "views" | "adds") =>
    (data.eventSeries ?? []).map((point) => ({
      key: point.date,
      label: point.date.slice(5),
      count: point[pick],
      revenueMinor: 0,
      units: 0,
    }));
  return (
    <>
      <section className="oc-kpis oc-kpis--four" aria-label="Customer numbers">
        <Kpi
          index={0}
          label="Live now"
          value={data.live?.activeUsers ?? 0}
          format={count}
          note="Active in the last 5 min"
          tone="good"
        />
        <Kpi
          index={1}
          label="Accounts"
          value={data.customers.length}
          format={count}
          note="Registered customers"
        />
        <Kpi
          index={2}
          label="Buyers"
          value={metrics.kpis.customers}
          format={count}
          note={`${metrics.kpis.repeatCustomers} repeat`}
        />
        <Kpi
          index={3}
          label="Newsletter"
          value={data.newsletterCount}
          format={count}
          note={`${data.wishlistCount} saved pieces`}
        />
      </section>

      <div className="oc-grid oc-grid--two">
        <Panel index={0} kicker="Attention" title="Page views by day">
          <BarChart
            rows={series("views")}
            valueKey="count"
            limit={14}
            format={(row) => `${row.count} views`}
            emptyLabel="No visits recorded yet"
          />
        </Panel>
        <Panel index={1} kicker="Intent" title="Added to bag by day">
          <BarChart
            rows={series("adds")}
            valueKey="count"
            limit={14}
            format={(row) => `${row.count} adds`}
            emptyLabel="No bag adds yet"
          />
        </Panel>
      </div>

      <Panel
        index={2}
        kicker="Looked at vs bought"
        title="What works, and what’s only admired"
      >
        <div className="oc-table">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="align-right">Views</th>
                <th className="align-right">Bag adds</th>
                <th className="align-right">Sold</th>
                <th className="align-right">View → bag</th>
                <th className="align-right">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {(data.productPerformance ?? []).map((row) => (
                <tr key={row.slug}>
                  <td>{displayName(row.name)}</td>
                  <td className="align-right">{row.views}</td>
                  <td className="align-right">{row.adds}</td>
                  <td className="align-right">{row.units}</td>
                  <td className="align-right">
                    {formatPercent(row.viewToBagRate)}
                  </td>
                  <td className="align-right">{money(row.revenueMinor)}</td>
                </tr>
              ))}
              {!data.productPerformance?.length && (
                <tr>
                  <td colSpan={6}>No on-site events recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="oc-grid oc-grid--three">
        <Panel index={3} kicker="Fit" title="Sizes people buy">
          <Donut
            rows={metrics.sizes.map((row) => ({
              key: row.key,
              label: row.label,
              value: row.units,
            }))}
            format={count}
            label="units"
          />
        </Panel>
        <Panel index={4} kicker="Colour" title="Colourways people buy">
          <Donut
            rows={metrics.colors.map((row) => ({
              key: row.key,
              label: row.label,
              value: row.units,
            }))}
            format={count}
            label="units"
          />
        </Panel>
        <Panel index={5} kicker="Search" title="What they type in">
          <BarChart
            rows={metrics.searches}
            valueKey="count"
            format={(row) => `${row.count}×`}
            emptyLabel="No searches yet"
          />
        </Panel>
      </div>

      <div className="oc-grid oc-grid--two">
        <Panel index={6} kicker="Interest" title="Pieces people open">
          <BarChart
            rows={metrics.productInterest}
            valueKey="count"
            format={(row) => `${row.count} opens`}
            emptyLabel="No product views yet"
          />
        </Panel>
        <Panel index={7} kicker="Loyal crew" title="Highest lifetime value">
          <div className="oc-table">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th className="align-right">Orders</th>
                  <th className="align-right">Spent</th>
                  <th className="align-right">Last</th>
                </tr>
              </thead>
              <tbody>
                {metrics.topCustomers.map((customer) => (
                  <tr key={customer.email}>
                    <td>{customer.email}</td>
                    <td className="align-right">{customer.orders}</td>
                    <td className="align-right">
                      {money(customer.revenueMinor)}
                    </td>
                    <td className="align-right">
                      {shortDate(customer.lastOrderAt)}
                    </td>
                  </tr>
                ))}
                {!metrics.topCustomers.length && (
                  <tr>
                    <td colSpan={4}>No customer orders in this range.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}

/* ─── Growth model ─────────────────────────────────────────────────────── */

export function GrowthView() {
  const { model, metrics, rangeDays, currency } = useData();
  return (
    <>
      <Panel index={0} kicker="Owner brief" title="Signals from the numbers">
        <Insights list={metrics.insights} />
      </Panel>
      {model ? (
        <section className="oc-panel oc-panel--bare">
          <BusinessMetrics metrics={model} currency={currency} />
        </section>
      ) : (
        <p className="oc-note">
          The server’s growth model appears here once the API is connected.
        </p>
      )}
      <section className="oc-panel oc-panel--bare">
        <AiAdvisor
          signals={{
            rangeDays,
            kpis: metrics.kpis,
            products: metrics.products,
            collections: metrics.collections,
            drops: metrics.drops,
            searches: metrics.searches,
          }}
        />
      </section>
    </>
  );
}
