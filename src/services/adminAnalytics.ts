import type {
  AdminEvent,
  AdminOrder,
  AdminProduct,
  AdminTip,
  BreakdownRow,
  DropRow,
  MetricRange,
  ProductAttention,
  SalesReport,
  SalesTotals,
  StockReport,
  TimePoint,
} from "../domain/admin";
import { drops } from "../data/drops";
import { displayName } from "../utils/displayName";
import { formatPercent } from "../utils/formatMoneyMinor";

const DAY_MS = 86_400_000;
/** At or under this many left, a size counts as running low. */
export const LOW_STOCK = 5;

/** Which piece each drop sells. The drop story lives in the site's code. */
const DROP_PIECES: Record<string, string> = {
  "time-doesnt-exist-here": "mind-01-psychedelic-hoodie",
  "life-in-scroll": "mind-02-psychedelic-hoodie",
  "unfinished-evolution": "mind-03-psychedelic-hoodie",
  "lost-in-the-frequency": "mind-04-psychedelic-hoodie",
  "too-many-tabs": "mind-05-psychedelic-hoodie",
};

/** The payment words the API uses once money is in ("paid" is a legacy one). */
const PAID = new Set(["succeeded", "collected", "paid"]);

export const isPaid = (order: AdminOrder) =>
  order.status !== "cancelled" && PAID.has(order.paymentStatus);

/** Cash still to come in: a live order whose payment is pending. */
export const isAwaitingCash = (order: AdminOrder) =>
  order.status !== "cancelled" && order.paymentStatus === "pending";

export const unitsIn = (order: AdminOrder) =>
  order.items.reduce((sum, item) => sum + item.quantity, 0);

const dayKey = (iso: string) => new Date(iso).toISOString().slice(0, 10);

function add(
  map: Map<string, BreakdownRow>,
  key: string,
  label: string,
  revenueMinor: number,
  units: number,
) {
  const row = map.get(key) ?? {
    key,
    label,
    revenueMinor: 0,
    units: 0,
    count: 0,
  };
  row.revenueMinor += revenueMinor;
  row.units += units;
  row.count += 1;
  map.set(key, row);
}

const byRevenue = (map: Map<string, BreakdownRow>) =>
  [...map.values()].sort(
    (a, b) => b.revenueMinor - a.revenueMinor || b.units - a.units,
  );

/** Finds the piece an order line belongs to, by id, SKU or name. */
function productFinder(products: readonly AdminProduct[]) {
  const index = new Map<string, AdminProduct>();
  for (const product of products) {
    index.set(product.id, product);
    index.set(product.slug, product);
    index.set(product.name.toLowerCase(), product);
    for (const variant of product.variants) index.set(variant.sku, product);
  }
  return (item: AdminOrder["items"][number]) =>
    index.get(item.productId ?? "") ??
    index.get(item.sku) ??
    index.get(item.productName.toLowerCase());
}

function totals(orders: AdminOrder[]): SalesTotals {
  const paid = orders.filter(isPaid);
  const cancelled = orders.filter((order) => order.status === "cancelled");
  const waiting = orders.filter(isAwaitingCash);
  const value = (list: AdminOrder[]) =>
    list.reduce((sum, order) => sum + order.totalMinor, 0);
  const perCustomer = new Map<string, number>();
  for (const order of paid) {
    const email = order.email.toLowerCase();
    perCustomer.set(email, (perCustomer.get(email) ?? 0) + 1);
  }
  const revenueMinor = value(paid);
  return {
    revenueMinor,
    orders: orders.length,
    paidOrders: paid.length,
    aovMinor: paid.length ? Math.round(revenueMinor / paid.length) : 0,
    units: paid.reduce((sum, order) => sum + unitsIn(order), 0),
    customers: perCustomer.size,
    repeatCustomers: [...perCustomer.values()].filter((n) => n > 1).length,
    cancelled: cancelled.length,
    cancelledMinor: value(cancelled),
    awaitingCash: waiting.length,
    awaitingCashMinor: value(waiting),
  };
}

/** The first moment of a window of whole UTC days that ends today. */
export function windowStart(rangeDays: number, now: Date): number {
  return Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - (rangeDays - 1),
  );
}

/**
 * Sales for the last `rangeDays` whole days, and for the same number of days
 * before them. Revenue counts paid orders only: cash collected, or a payment
 * that succeeded, on an order that wasn't cancelled.
 */
export function computeSales(
  orders: readonly AdminOrder[],
  products: readonly AdminProduct[],
  rangeDays: MetricRange,
  now = new Date(),
): SalesReport {
  const start = windowStart(rangeDays, now);
  const previousStart = start - rangeDays * DAY_MS;
  const end = now.getTime();
  const between = (from: number, to: number) =>
    orders.filter((order) => {
      const at = Date.parse(order.createdAt);
      return at >= from && at <= to;
    });
  const current = between(start, end);
  const paid = current.filter(isPaid);

  const days = new Map<string, TimePoint>();
  for (let day = 0; day < rangeDays; day += 1) {
    const date = new Date(start + day * DAY_MS);
    const key = date.toISOString().slice(0, 10);
    days.set(key, {
      date: key,
      label: date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
      revenueMinor: 0,
      orders: 0,
      units: 0,
    });
  }

  const find = productFinder(products);
  const productRows = new Map<string, BreakdownRow>();
  const sizeRows = new Map<string, BreakdownRow>();
  const colorRows = new Map<string, BreakdownRow>();
  const customers = new Map<string, SalesReport["topCustomers"][number]>();

  for (const order of paid) {
    const point = days.get(dayKey(order.createdAt));
    if (point) {
      point.revenueMinor += order.totalMinor;
      point.orders += 1;
      point.units += unitsIn(order);
    }
    const email = order.email.toLowerCase();
    const customer = customers.get(email) ?? {
      email: order.email,
      orders: 0,
      revenueMinor: 0,
      lastOrderAt: "",
    };
    customer.orders += 1;
    customer.revenueMinor += order.totalMinor;
    if (order.createdAt > customer.lastOrderAt)
      customer.lastOrderAt = order.createdAt;
    customers.set(email, customer);

    for (const item of order.items) {
      const value = item.unitPriceMinor * item.quantity;
      // Best sellers rank pieces, not sizes: one piece never appears twice.
      const product = find(item);
      add(
        productRows,
        product?.slug ?? item.sku,
        product?.name ?? item.productName,
        value,
        item.quantity,
      );
      const size = item.size.toUpperCase();
      add(sizeRows, size, size, value, item.quantity);
      add(
        colorRows,
        item.color.toLowerCase(),
        item.color,
        value,
        item.quantity,
      );
    }
  }

  return {
    rangeDays,
    now: totals(current),
    previous: totals(between(previousStart, start - 1)),
    trend: [...days.values()],
    products: byRevenue(productRows),
    sizes: byRevenue(sizeRows),
    colors: byRevenue(colorRows),
    topCustomers: [...customers.values()].sort(
      (a, b) => b.revenueMinor - a.revenueMinor,
    ),
  };
}

export function computeStock(products: readonly AdminProduct[]): StockReport {
  const variants = products.flatMap((product) => product.variants);
  const units = (variant: (typeof variants)[number]) =>
    Math.max(0, variant.stockQuantity);
  return {
    units: variants.reduce((sum, variant) => sum + units(variant), 0),
    valueMinor: variants.reduce(
      (sum, variant) =>
        sum + units(variant) * (variant.salePriceMinor ?? variant.priceMinor),
      0,
    ),
    low: variants
      .filter((v) => v.stockQuantity > 0 && v.stockQuantity <= LOW_STOCK)
      .sort(
        (a, b) =>
          a.stockQuantity - b.stockQuantity || a.sku.localeCompare(b.sku),
      ),
    out: variants.filter((variant) => variant.stockQuantity <= 0),
  };
}

/**
 * Each drop's visits, cart adds and paid sales. Visits come from its piece's
 * page (the shop records those); sales from paid orders, counted once each.
 */
export function computeDrops(
  attention: readonly ProductAttention[],
  sales: SalesReport | undefined,
): DropRow[] {
  return drops
    .map((drop) => {
      const productSlug = DROP_PIECES[drop.slug] ?? drop.slug;
      const seen = attention.find((row) => row.slug === productSlug);
      const sold = sales?.products.find((row) => row.key === productSlug);
      return {
        slug: drop.slug,
        productSlug,
        name: drop.name,
        views: seen?.views ?? 0,
        adds: seen?.adds ?? 0,
        units: sold?.units ?? 0,
        revenueMinor: sold?.revenueMinor ?? 0,
      };
    })
    .sort((a, b) => b.revenueMinor - a.revenueMinor || b.views - a.views);
}

/** What shoppers typed into search, most frequent first. */
export function searchTerms(
  events: readonly AdminEvent[],
): { term: string; count: number }[] {
  const terms = new Map<string, { term: string; count: number }>();
  for (const event of events) {
    const term = event.type === "search" ? event.query?.trim() : "";
    if (!term) continue;
    const row = terms.get(term.toLowerCase()) ?? { term, count: 0 };
    row.count += 1;
    terms.set(term.toLowerCase(), row);
  }
  return [...terms.values()].sort((a, b) => b.count - a.count);
}

/** Plain observations from the numbers. Each one is checkable on its page. */
export function computeTips({
  sales,
  stock,
  attention = [],
}: {
  sales?: SalesReport;
  stock?: StockReport;
  attention?: readonly ProductAttention[];
}): AdminTip[] {
  const tips: AdminTip[] = [];
  if (stock?.out.length)
    tips.push({
      tone: "action",
      title: `${stock.out.length} ${stock.out.length === 1 ? "size is" : "sizes are"} sold out`,
      body: "Shoppers see these as unavailable until you add stock.",
      to: "/admin/inventory?show=out",
    });
  if (stock?.low.length) {
    const first = stock.low
      .slice(0, 2)
      .map(
        (v) =>
          `${displayName(v.productName)}, ${v.color} ${v.size} (${v.stockQuantity} left)`,
      )
      .join("; ");
    tips.push({
      tone: "watch",
      title: `${stock.low.length} ${stock.low.length === 1 ? "size is" : "sizes are"} close to sold out`,
      body: `Lowest: ${first}.`,
      to: "/admin/inventory?show=low",
    });
  }
  if (sales && sales.now.orders >= 5) {
    const rate = sales.now.cancelled / sales.now.orders;
    if (rate > 0.08)
      tips.push({
        tone: "watch",
        title: `${formatPercent(rate)} of orders were cancelled`,
        body: `${sales.now.cancelled} of ${sales.now.orders} orders in the last ${sales.rangeDays} days.`,
        to: "/admin/orders?status=cancelled",
      });
  }
  const admired = attention
    .filter((row) => row.views >= 20 && !row.units)
    .sort((a, b) => b.views - a.views)[0];
  if (admired)
    tips.push({
      tone: "watch",
      title: `${displayName(admired.name)} is looked at, not ordered`,
      body: `${admired.views} views and no orders in this period.`,
      to: "/admin/analytics/demand",
    });
  const best = sales?.products[0];
  if (best)
    tips.push({
      tone: "good",
      title: `${displayName(best.label)} leads sales`,
      body: `${best.units} ${best.units === 1 ? "piece" : "pieces"} paid for in the last ${sales!.rangeDays} days.`,
      to: "/admin/analytics",
    });
  return tips;
}
