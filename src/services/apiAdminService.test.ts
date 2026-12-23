import { afterEach, describe, expect, it, vi } from "vitest";
import { orderParams, readProduct, apiAdminService } from "./apiAdminService";

afterEach(() => vi.unstubAllGlobals());

describe("orderParams", () => {
  it("sends only the filters that are set, with repeated statuses", () => {
    const params = new URLSearchParams(
      orderParams({
        page: 2,
        pageSize: 25,
        status: ["pending_payment", "confirmed"],
        email: " ada@example.com ",
        phone: "",
        from: "2026-11-01",
      }),
    );
    expect(params.getAll("status")).toEqual(["pending_payment", "confirmed"]);
    expect(params.get("email")).toBe("ada@example.com");
    expect(params.get("from_date")).toBe("2026-11-01");
    expect(params.has("phone")).toBe(false);
    expect(params.has("to_date")).toBe(false);
  });
});

describe("readProduct", () => {
  it("reads the admin list's minor units and the shop list's pounds alike", () => {
    const base = { id: "p", slug: "p", name: "Piece", price: 800 };
    const admin = readProduct(
      { ...base, variants: [{ id: "v", price_minor: 100_000 }] },
      true,
      false,
    );
    const shop = readProduct(
      {
        ...base,
        salePrice: 800,
        variants: [{ id: "v", price: 1000, salePrice: 800 }],
      },
      true,
      true,
    );
    expect(admin.priceMinor).toBe(100_000);
    expect(shop.priceMinor).toBe(100_000);
    expect(shop.salePriceMinor).toBe(80_000);
    expect(shop.variants[0].salePriceMinor).toBe(80_000);
    expect([admin.featured, shop.featured]).toEqual([false, true]);
  });
});

describe("the order window", () => {
  it("reads page after page until it has every order", async () => {
    const page = (number: number, count: number) => ({
      items: Array.from({ length: count }, (_, i) => ({
        id: `${number}-${i}`,
      })),
      total: 201,
      page: number,
      page_size: 100,
    });
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = new URL(String(input), "http://localhost");
        asked.push(url.pathname);
        const number = Number(url.searchParams.get("page"));
        return Promise.resolve(
          new Response(JSON.stringify(page(number, number < 3 ? 100 : 1)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        );
      }),
    );
    const window = await apiAdminService.ordersSince(180);
    expect(window.orders).toHaveLength(201);
    expect(window.total).toBe(201);
    expect(asked).toHaveLength(3);
  });
});
