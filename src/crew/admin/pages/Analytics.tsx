import { useMemo, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import type { BreakdownRow, SalesReport } from "../../../domain/admin";
import {
  computeDrops,
  computeTips,
  searchTerms,
} from "../../../services/adminAnalytics";
import { formatPercent } from "../../../utils/formatMoneyMinor";
import { Advisor, advisorSignals } from "../Advisor";
import { TimeChart } from "../charts";
import {
  useActivity,
  useAttention,
  useEvents,
  useSales,
  useServerMetrics,
  useStock,
} from "../data";
import { change, count, day, displayName, money, plural } from "../format";
import {
  Block,
  Choice,
  Empty,
  Figure,
  Figures,
  PageHead,
  Panel,
  PiecePhoto,
  Ranked,
  Table,
} from "../kit";
import { useConsoleStore } from "../store";
import { Tabs } from "../Tabs";
import { Tips } from "./Command";

const TABS = [
  { key: "sales", name: "Sales" },
  { key: "demand", name: "Demand" },
  { key: "drops", name: "Drops" },
  { key: "model", name: "Growth model" },
] as const;

const short = (value: number) =>
  new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);

const METRICS = {
  revenueMinor: {
    name: "Revenue",
    format: money,
    axis: (value: number) => short(value / 100),
  },
  orders: {
    name: "Paid orders",
    format: (value: number) => plural(value, "order"),
    axis: short,
  },
  units: {
    name: "Pieces",
    format: (value: number) => plural(value, "piece"),
    axis: short,
  },
} as const;
type Metric = keyof typeof METRICS;

const byUnits = (rows: readonly BreakdownRow[], photos = false) =>
  [...rows]
    .sort((a, b) => b.units - a.units)
    .slice(0, 6)
    .map((row) => ({
      key: row.key,
      name: displayName(row.label),
      value: row.units,
      text: `${count(row.units)} for ${money(row.revenueMinor)}`,
      ...(photos ? { photo: <PiecePhoto slug={row.key} /> } : {}),
    }));

function SalesFigures({ sales }: { sales: SalesReport }) {
  const { now, previous } = sales;
  return (
    <Figures label="Sales">
      <Figure
        label="Revenue"
        value={money(now.revenueMinor)}
        change={change(now.revenueMinor, previous.revenueMinor)}
        note={`from ${money(previous.revenueMinor)}`}
      />
      <Figure
        label="Paid orders"
        value={count(now.paidOrders)}
        change={change(now.paidOrders, previous.paidOrders)}
        note={`of ${count(now.orders)} placed`}
      />
      <Figure
        label="Average paid order"
        value={money(now.aovMinor)}
        change={change(now.aovMinor, previous.aovMinor)}
        note={`from ${money(previous.aovMinor)}`}
      />
      <Figure
        label="Came back"
        value={
          now.customers
            ? formatPercent(now.repeatCustomers / now.customers)
            : "–"
        }
        note={`${count(now.repeatCustomers)} of ${plural(now.customers, "buyer")} paid twice or more`}
      />
      <Figure
        label="Cancelled"
        value={count(now.cancelled)}
        note={`worth ${money(now.cancelledMinor)}`}
      />
    </Figures>
  );
}

function Sales() {
  const range = useConsoleStore((state) => state.range);
  const { query, sales, partial } = useSales(range);
  const [metric, setMetric] = useState<Metric>("revenueMinor");
  const shape = METRICS[metric];
  return (
    <Block query={query} rows={8}>
      {() =>
        sales && (
          <>
            {partial && (
              <p className="oc-notice" role="note">
                {partial}
              </p>
            )}
            <SalesFigures sales={sales} />
            <Panel
              title={`${shape.name} per day`}
              note="Paid orders, by the day they were placed."
              action={
                <Choice
                  label="Measure"
                  value={metric}
                  onChange={(value) => setMetric(value as Metric)}
                  options={Object.entries(METRICS).map(([value, item]) => ({
                    value,
                    name: item.name,
                  }))}
                />
              }
            >
              <TimeChart
                name={`${shape.name} per day, last ${range} days`}
                points={sales.trend.map((point) => ({
                  key: point.date,
                  label: point.label,
                  value: point[metric],
                }))}
                format={shape.format}
                axis={shape.axis}
                kind={metric === "revenueMinor" ? "line" : "columns"}
              />
            </Panel>
            <div className="oc-thirds">
              <Panel title="Pieces" note="Sold, and what they brought in">
                <Ranked
                  rows={byUnits(sales.products, true)}
                  empty="No paid orders in this period."
                />
              </Panel>
              <Panel title="Sizes" note="Sold, and what they brought in">
                <Ranked
                  rows={byUnits(sales.sizes)}
                  empty="No paid orders in this period."
                />
              </Panel>
              <Panel title="Colours" note="Sold, and what they brought in">
                <Ranked
                  rows={byUnits(sales.colors)}
                  empty="No paid orders in this period."
                />
              </Panel>
            </div>
            <Panel title="Top buyers" note="Paid orders in this period">
              <Table
                label="Top buyers"
                rows={sales.topCustomers.slice(0, 8)}
                rowKey={(row) => row.email}
                empty={
                  <p className="oc-quiet">No paid orders in this period.</p>
                }
                columns={[
                  { head: "Email", phone: "title", cell: (row) => row.email },
                  { head: "Last order", cell: (row) => day(row.lastOrderAt) },
                  {
                    head: "Orders",
                    number: true,
                    cell: (row) => count(row.orders),
                  },
                  {
                    head: "Paid",
                    number: true,
                    cell: (row) => money(row.revenueMinor),
                  },
                ]}
              />
            </Panel>
          </>
        )
      }
    </Block>
  );
}

function Demand() {
  const range = useConsoleStore((state) => state.range);
  const activity = useActivity(range);
  const attention = useAttention(range);
  const events = useEvents(range);
  const terms = useMemo(() => searchTerms(events.data ?? []), [events.data]);
  return (
    <>
      <Panel title="Page views per day" note="Every page and piece opened.">
        <Block query={activity} rows={5}>
          {(days) => (
            <TimeChart
              name={`Page views per day, last ${range} days`}
              points={days.map((point) => ({
                key: point.date,
                label: day(`${point.date}T12:00:00Z`),
                value: point.views,
              }))}
              format={(value) => plural(value, "view")}
              axis={short}
            />
          )}
        </Block>
      </Panel>
      <Panel
        title="Looked at, added, ordered"
        note="Ordered value counts every order, paid or not. It is not revenue."
      >
        <Block query={attention} rows={5}>
          {(rows) => (
            <Table
              label="Interest in each piece"
              rows={[...rows].sort((a, b) => b.views - a.views)}
              rowKey={(row) => row.slug}
              empty={
                <Empty title="No visits recorded yet">
                  Views and cart adds appear once shoppers open a piece.
                </Empty>
              }
              columns={[
                {
                  head: "Piece",
                  phone: "title",
                  cell: (row) => displayName(row.name || row.slug),
                },
                {
                  head: "Views",
                  number: true,
                  cell: (row) => count(row.views),
                },
                {
                  head: "Added to cart",
                  number: true,
                  cell: (row) =>
                    `${count(row.adds)}${
                      row.views
                        ? ` (${formatPercent(row.adds / row.views)})`
                        : ""
                    }`,
                },
                {
                  head: "Ordered",
                  number: true,
                  cell: (row) => count(row.units),
                },
                {
                  head: "Ordered value",
                  number: true,
                  cell: (row) => money(row.orderedMinor),
                },
              ]}
            />
          )}
        </Block>
      </Panel>
      <Panel
        title="Searched for"
        note={
          (events.data?.length ?? 0) >= 2000
            ? "From the newest 2,000 shop events in this period."
            : "What shoppers typed into search."
        }
      >
        <Block query={events} rows={3}>
          {() => (
            <Ranked
              empty="Nobody has searched in this period."
              rows={terms.slice(0, 10).map((row) => ({
                key: row.term,
                name: row.term,
                value: row.count,
                text: plural(row.count, "time"),
              }))}
            />
          )}
        </Block>
      </Panel>
    </>
  );
}

function Drops() {
  const range = useConsoleStore((state) => state.range);
  const attention = useAttention(range);
  const { sales } = useSales(range);
  return (
    <Panel
      title="Every drop"
      note="Visits and cart adds on the drop’s piece, and its paid orders."
    >
      <Block query={attention} rows={5}>
        {(rows) => (
          <Table
            label="Drops"
            rows={computeDrops(rows, sales)}
            rowKey={(row) => row.slug}
            empty={<Empty title="No drops yet" />}
            columns={[
              {
                head: "Drop",
                phone: "title",
                cell: (row) => (
                  <span className="oc-with-photo">
                    <PiecePhoto slug={row.productSlug} />
                    {displayName(row.name)}
                  </span>
                ),
              },
              { head: "Views", number: true, cell: (row) => count(row.views) },
              {
                head: "Added to cart",
                number: true,
                cell: (row) => count(row.adds),
              },
              { head: "Sold", number: true, cell: (row) => count(row.units) },
              {
                head: "Revenue",
                number: true,
                cell: (row) => money(row.revenueMinor),
              },
            ]}
          />
        )}
      </Block>
    </Panel>
  );
}

const FORMULA_NAMES: Record<string, string> = {
  net_revenue_minor: "Net revenue",
  aov_minor: "Average order",
  units_per_order: "Pieces per order",
  conversion_proxy: "Carts that became orders",
  repeat_rate: "Came back",
  purchase_frequency: "Orders per buyer",
  clv_minor: "Worth of a buyer",
  sell_through: "Sold through",
  inventory_turnover: "Stock turned over",
  gross_margin_proxy: "Margin, estimated",
  days_of_cover: "Days of stock left",
  revenue_growth: "Revenue growth",
};

function Model() {
  const range = useConsoleStore((state) => state.range);
  const model = useServerMetrics(range);
  const { sales } = useSales(range);
  const { stock } = useStock();
  const attention = useAttention(range);
  const events = useEvents(range);
  const tips = computeTips({ sales, stock, attention: attention.data });
  return (
    <>
      <Block query={model} rows={6}>
        {({ kpis, months, formulas, assumptions }) => {
          const cost = Number(assumptions.cogs_ratio);
          return (
            <>
              <Figures label="Growth model">
                <Figure
                  label="Worth of a buyer"
                  value={money(kpis.clvMinor ?? 0)}
                  note="estimate"
                />
                <Figure
                  label="Sold through"
                  value={formatPercent(kpis.sellThrough ?? 0)}
                  note="of the stock there was"
                />
                <Figure
                  label="Days of stock left"
                  value={kpis.daysOfCover ? count(kpis.daysOfCover) : "–"}
                  note="at this period’s pace"
                />
                <Figure
                  label="Carts that became orders"
                  value={formatPercent(kpis.conversionProxy ?? 0)}
                  note={`${count(kpis.activeCarts ?? 0)} still open`}
                />
                <Figure
                  label="Margin, estimated"
                  value={formatPercent(kpis.grossMarginProxy ?? 0)}
                  note={
                    cost
                      ? `assumes cost is ${formatPercent(cost)} of price`
                      : "assumed cost"
                  }
                />
                <Figure
                  label="Saved pieces"
                  value={count(kpis.wishlistCount ?? 0)}
                  note={`${count(kpis.newsletterCount ?? 0)} newsletter sign-ups`}
                />
              </Figures>
              <Panel title="Revenue per month" note="Paid orders only.">
                {months.length ? (
                  <TimeChart
                    name="Revenue per month"
                    kind="columns"
                    points={months.map((month) => ({
                      key: month.key,
                      label: month.label,
                      value: month.revenueMinor,
                    }))}
                    format={money}
                    axis={(value) => short(value / 100)}
                  />
                ) : (
                  <p className="oc-quiet">No paid orders yet.</p>
                )}
              </Panel>
              <details className="oc-more">
                <summary>How these are worked out</summary>
                <p className="oc-quiet">
                  No cost per piece is recorded, so the margin and stock
                  turnover rest on an assumed cost. Treat them as a guide.
                </p>
                <dl className="oc-facts">
                  {Object.entries(formulas).map(([key, formula]) => (
                    <div key={key}>
                      <dt>{FORMULA_NAMES[key] ?? key}</dt>
                      <dd>{formula.replaceAll("_", " ")}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </>
          );
        }}
      </Block>
      <Panel title="Worth a look">
        <Tips tips={tips} />
      </Panel>
      <Advisor
        signals={advisorSignals({
          rangeDays: range,
          sales,
          stock,
          drops: computeDrops(attention.data ?? [], sales),
          searches: searchTerms(events.data ?? []),
          model: model.data,
        })}
      />
    </>
  );
}

const VIEWS = { sales: Sales, demand: Demand, drops: Drops, model: Model };

export default function Analytics() {
  const { tab = "sales" } = useParams();
  if (!(tab in VIEWS)) return <Navigate to="/admin/analytics" replace />;
  const View = VIEWS[tab as keyof typeof VIEWS];
  return (
    <>
      <PageHead title="Analytics" range />
      <Tabs label="Analytics" base="/admin/analytics" tabs={TABS} />
      <View />
    </>
  );
}
