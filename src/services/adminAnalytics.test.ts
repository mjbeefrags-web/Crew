import { describe, expect, it } from "vitest";
import type {
  AdminOrder,
  AdminProduct,
  AdminVariant,
  ProductAttention,
} from "../domain/admin";
import {
  computeDrops,
  computeSales,
  computeStock,
  computeTips,
  isAwaitingCash,
  isPaid,
  searchTerms,
  windowStart,
} from "./adminAnalytics";

const NOW = new Date("2026-11-24T12:00:00Z");
const iso = (daysAgo: number) =>
  new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();

const line = (
  sku: string,
  productName: string,
  size: string,
  quantity: number,
  unitPriceMinor: number,
) => ({ sku, productName, size, color: "Black", quantity, unitPriceMinor });

const order = (
  id: string,
  daysAgo: number,
  change: Partial<AdminOrder> = {},
): AdminOrder => ({
  id,
  createdAt: iso(daysAgo),
  email: "one@example.com",
  currency: "EGP",
  status: "delivered",
  paymentStatus: "collected",
  subtotalMinor: 10_000,
  deliveryMinor: 0,
  totalMinor: 10_000,
  items: [line("MIND-M", "Life in Scroll Hoodie", "M", 1, 10_000)],
  ...change,
});

const variant = (
  sku: string,
  stockQuantity: number,
  salePriceMinor?: number,
): AdminVariant => ({
  id: sku,
  productId: "p2",
  sku,
  productName: "Life in Scroll Hoodie",
  category: "hoodies",
  collection: "",
  size: sku.split("-")[1],
  color: "Black",
  priceMinor: 10_000,
  ...(salePriceMinor ? { salePriceMinor } : {}),
  stockQuantity,
});

const scroll: AdminProduct = {
  id: "p2",
  slug: "mind-02-psychedelic-hoodie",
  name: "Life in Scroll Hoodie",
  description: "",
  category: "hoodies",
  collection: "",
  currency: "EGP",
  priceMinor: 10_000,
  onSale: true,
  featured: false,
  isNew: false,
  bestSeller: false,
  imageUrl: "",
  variants: [
    variant("MIND-M", 3, 8_000),
    variant("MIND-L", 0),
    variant("MIND-S", 5),
    variant("MIND-XL", 6),
  ],
};

const orders = [
  order("a", 1),
  order("b", 2, {
    totalMinor: 19_000,
    items: [
      line("MIND-L", "Life in Scroll Hoodie", "l", 1, 9_000),
      line("OLD-1", "Retired tee", "M", 1, 10_000),
    ],
  }),
  order("c", 1, {
    email: "two@example.com",
    status: "confirmed",
    paymentStatus: "pending",
    totalMinor: 7_000,
  }),
  order("d", 3, { status: "cancelled", paymentStatus: "no_charge" }),
  order("e", 8, { totalMinor: 5_000 }),
];

describe("which money counts", () => {
  it("counts collected cash and succeeded payments, never a cancelled order", () => {
    expect(isPaid(order("x", 0))).toBe(true);
    expect(isPaid(order("x", 0, { paymentStatus: "succeeded" }))).toBe(true);
    expect(isPaid(order("x", 0, { paymentStatus: "pending" }))).toBe(false);
    expect(isPaid(order("x", 0, { status: "cancelled" }))).toBe(false);
  });

  it("treats only pending payments on live orders as cash to come", () => {
    const pending = { paymentStatus: "pending" };
    expect(isAwaitingCash(order("x", 0, pending))).toBe(true);
    // Collected cash was once counted as still owed.
    expect(isAwaitingCash(order("x", 0))).toBe(false);
    expect(
      isAwaitingCash(order("x", 0, { ...pending, status: "cancelled" })),
    ).toBe(false);
  });
});

describe("computeSales", () => {
  const sales = computeSales(orders, [scroll], 7, NOW);

  it("adds up paid orders in minor units and keeps the rest apart", () => {
    expect(sales.now).toEqual({
      revenueMinor: 29_000,
      orders: 4,
      paidOrders: 2,
      aovMinor: 14_500,
      units: 3,
      customers: 1,
      repeatCustomers: 1,
      cancelled: 1,
      cancelledMinor: 10_000,
      awaitingCash: 1,
      awaitingCashMinor: 7_000,
    });
  });

  it("compares with the same number of days before", () => {
    expect(sales.previous).toMatchObject({ revenueMinor: 5_000, orders: 1 });
  });

  it("gives every day of the window a point, today last", () => {
    expect(sales.trend).toHaveLength(7);
    expect(sales.trend.at(-1)?.date).toBe("2026-11-24");
    expect(sales.trend[0].date).toBe("2026-11-18");
    expect(sales.trend.reduce((sum, day) => sum + day.revenueMinor, 0)).toBe(
      sales.now.revenueMinor,
    );
  });

  it("includes an order from the first moment of the first day", () => {
    const first = new Date(windowStart(7, NOW)).toISOString();
    const report = computeSales(
      [order("x", 0, { createdAt: first })],
      [],
      7,
      NOW,
    );
    expect(report.now.orders).toBe(1);
    expect(report.trend[0].orders).toBe(1);
  });

  it("ranks a piece once, whatever sizes sold", () => {
    expect(sales.products.map((row) => [row.key, row.units])).toEqual([
      ["mind-02-psychedelic-hoodie", 2],
      ["OLD-1", 1],
    ]);
    expect(sales.sizes.map((row) => row.key)).toEqual(["M", "L"]);
  });

  it("handles no orders without dividing by zero", () => {
    const empty = computeSales([], [], 30, NOW);
    expect(empty.now.aovMinor).toBe(0);
    expect(empty.trend).toHaveLength(30);
    expect(empty.products).toEqual([]);
  });
});

describe("computeStock", () => {
  it("values stock at the price a shopper pays and sorts what is short", () => {
    const stock = computeStock([scroll]);
    expect(stock.units).toBe(14);
    expect(stock.valueMinor).toBe(3 * 8_000 + 11 * 10_000);
    expect(stock.low.map((v) => v.sku)).toEqual(["MIND-M", "MIND-S"]);
    expect(stock.out.map((v) => v.sku)).toEqual(["MIND-L"]);
  });
});

const seen = (change: Partial<ProductAttention>): ProductAttention => ({
  slug: "mind-02-psychedelic-hoodie",
  name: "Life in Scroll Hoodie",
  views: 40,
  adds: 4,
  units: 2,
  orderedMinor: 20_000,
  ...change,
});

describe("computeDrops", () => {
  it("counts each drop's paid sales once, under its own piece", () => {
    const sales = computeSales(orders, [scroll], 7, NOW);
    const rows = computeDrops([seen({})], sales);
    expect(rows[0]).toMatchObject({
      slug: "life-in-scroll",
      views: 40,
      adds: 4,
      units: 2,
      revenueMinor: 19_000,
    });
    expect(
      rows.slice(1).every((row) => row.revenueMinor === 0 && row.views === 0),
    ).toBe(true);
  });
});

describe("searchTerms", () => {
  it("groups the same words whatever their case, and skips empty ones", () => {
    const search = (id: string, query?: string) => ({
      id,
      type: "search" as const,
      createdAt: iso(1),
      query,
    });
    expect(
      searchTerms([
        search("1", "Black"),
        search("2", "hoodie "),
        search("3", "Hoodie"),
        search("4", " "),
        { ...search("5", "hoodie"), type: "fit_check" },
      ]),
    ).toEqual([
      { term: "hoodie", count: 2 },
      { term: "Black", count: 1 },
    ]);
  });
});

describe("computeTips", () => {
  const titles = (input: Parameters<typeof computeTips>[0]) =>
    computeTips(input).map((tip) => tip.title);

  it("says what the numbers show, and where to act on it", () => {
    const tips = computeTips({
      sales: computeSales(orders, [scroll], 7, NOW),
      stock: computeStock([scroll]),
      attention: [seen({ units: 0 })],
    });
    expect(tips.map((tip) => tip.title)).toEqual([
      "1 size is sold out",
      "2 sizes are close to sold out",
      "Life in Scroll Hoodie is looked at, not ordered",
      "Life in Scroll Hoodie leads sales",
    ]);
    expect(tips.every((tip) => tip.to?.startsWith("/admin"))).toBe(true);
  });

  it("stays quiet with nothing to say, and about a rate from few orders", () => {
    expect(titles({})).toEqual([]);
    const few = [order("x", 1, { status: "cancelled" }), order("y", 1)];
    expect(
      titles({ sales: computeSales(few, [scroll], 7, NOW) }).some((title) =>
        title.includes("cancelled"),
      ),
    ).toBe(false);
  });

  it("never states a delivery offer the shop hasn't confirmed", () => {
    const text = JSON.stringify(
      computeTips({
        sales: computeSales(orders, [scroll], 7, NOW),
        stock: computeStock([scroll]),
      }),
    );
    expect(text).not.toMatch(/free delivery|EGP 100\b/i);
  });
});
