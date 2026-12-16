import { describe, expect, it } from "vitest";
import { editorials, photoFor } from "./data/editorial";
import { sortSizes } from "./lib/catalog";
import {
  deliveryMinor,
  FREE_STANDARD_FROM_MINOR,
  STANDARD_MINOR,
} from "./lib/delivery";
import { FACTS } from "./lib/facts";
import { formatMinor, formatPrice, toMinor } from "./lib/money";
import { canonicalFor, pieceLink, withSearch } from "./routes/legacy";

describe("legacy routes", () => {
  it.each([
    [
      "/products/mind-01-psychedelic-hoodie",
      "/shop/mind-01-psychedelic-hoodie",
    ],
    [
      "/v2/products/mind-02-psychedelic-hoodie",
      "/shop/mind-02-psychedelic-hoodie",
    ],
    ["/v2", "/"],
    ["/v2/shop", "/shop"],
    ["/v2/cart", "/cart"],
    ["/v2/wishlist", "/saved"],
    ["/v2/account/orders/abc", "/account/orders/abc"],
    ["/v2/auth/callback", "/auth/callback"],
    ["/new-arrivals", "/shop?sort=newest"],
    ["/search", "/shop"],
    ["/showroom", "/shop"],
    ["/drops", "/shop"],
    ["/drops/psychedelic-minds", "/shop"],
    ["/find-stores", "/contact"],
    ["/find-stores/cairo", "/contact"],
    ["/faq", "/contact"],
    ["/support", "/contact"],
    ["/shipping", "/delivery"],
    ["/policies/privacy", "/privacy"],
    ["/policies/terms", "/terms"],
    ["/wishlist", "/saved"],
    ["/order-confirmation/ORD-1", "/order/ORD-1"],
    ["/concept", "/about"],
    ["/design-system", "/"],
    ["/products/x/", "/shop/x"],
  ])("%s -> %s", (from, to) => {
    expect(canonicalFor(from)).toBe(to);
  });

  it("leaves unknown paths to the 404 page", () => {
    expect(canonicalFor("/nothing-here")).toBeNull();
    expect(canonicalFor("/v2/nothing-here")).toBeNull();
    expect(canonicalFor("/shop")).toBeNull();
  });

  it("opens an old drop link on the piece and colour it names", () => {
    const old = "?entered=1&piece=mind-02&mood=ACID&colour=Deep+Red&size=M";
    for (const path of ["/drops/psychedelic-minds", "/shop"])
      expect(pieceLink(path, old)).toBe(
        "/shop/mind-02-psychedelic-hoodie?colour=Deep+Red",
      );
    expect(pieceLink("/shop", "?colour=Black")).toBeNull();
    expect(pieceLink("/shop", "?piece=mind-99")).toBeNull();
    expect(pieceLink("/about", old)).toBeNull();
  });

  it("carries the query string and hash, without overriding the target's own", () => {
    expect(withSearch("/auth/callback", "?status=ok&code=abc")).toBe(
      "/auth/callback?status=ok&code=abc",
    );
    expect(
      withSearch("/shop?sort=newest", "?sort=price-asc&q=tabs", "#top"),
    ).toBe("/shop?sort=newest&q=tabs#top");
    expect(withSearch("/shop", "")).toBe("/shop");
  });
});

describe("money", () => {
  it("formats in the currency it is given and never converts", () => {
    expect(formatPrice(88, "EGP")).toMatch(/88/);
    expect(formatPrice(88, "EGP")).toMatch(/EGP|E£|ج\.م/);
    expect(formatPrice(88, "USD")).toMatch(/\$|US/);
  });
  it("drops fraction digits only for whole amounts", () => {
    expect(formatPrice(88, "USD")).not.toMatch(/\.00/);
    expect(formatPrice(88.5, "USD")).toMatch(/88\.50/);
  });
  it("converts major to minor units without float drift", () => {
    expect(toMinor(88)).toBe(8800);
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(formatMinor(1600, "USD")).toMatch(/16/);
  });
});

describe("delivery mirrors the backend fee rules", () => {
  it("charges standard below the free threshold", () => {
    expect(deliveryMinor(8800, "standard")).toBe(STANDARD_MINOR);
  });
  it("makes standard free from the threshold", () => {
    expect(deliveryMinor(FREE_STANDARD_FROM_MINOR, "standard")).toBe(0);
    expect(deliveryMinor(17600, "standard")).toBe(0);
  });
  it("charges nothing for an empty cart", () => {
    expect(deliveryMinor(0, "standard")).toBe(0);
  });
  it("uses the backend's values", () => {
    expect([STANDARD_MINOR, FREE_STANDARD_FROM_MINOR]).toEqual([700, 10000]);
  });
});

describe("editorial data", () => {
  it("has the five pieces with distinct slugs and artwork", () => {
    expect(editorials).toHaveLength(5);
    expect(new Set(editorials.map((item) => item.slug)).size).toBe(5);
    for (const item of editorials) expect(item.artwork).toMatch(/\.webp$/);
  });
  it("falls back to the API image for an unknown colour", () => {
    expect(photoFor(editorials[0]!.slug, "Ultraviolet", "/api.webp")).toBe(
      "/api.webp",
    );
    expect(photoFor("unknown", "Black", "/api.webp")).toBe("/api.webp");
  });
});

describe("unconfirmed facts stay unpublished", () => {
  it("has no invented specs or contact details", () => {
    expect(FACTS.fabric).toBeNull();
    expect(FACTS.measurements).toBeNull();
    expect(FACTS.contact.email).toBeNull();
    expect(FACTS.contact.phone).toBeNull();
  });
});

describe("checkout phone rule", () => {
  it("accepts the numbers Egyptian customers type", async () => {
    const { isPlausiblePhone } = await import("./lib/phone");
    for (const value of [
      "01001234567",
      "0100 123 4567",
      "+20 100 123 4567",
      "(02) 2345-6789",
    ])
      expect(isPlausiblePhone(value), value).toBe(true);
  });
  it("refuses what the API would refuse", async () => {
    const { isPlausiblePhone } = await import("./lib/phone");
    for (const value of [
      "",
      "12345",
      "call me",
      "0100-abc-4567",
      "+20 100 123 4567 890 12",
    ])
      expect(isPlausiblePhone(value), value).toBe(false);
  });
});

describe("size order", () => {
  it("puts garment sizes smallest first and unknown sizes last", () => {
    expect(sortSizes(["L", "M", "S", "XL"])).toEqual(["S", "M", "L", "XL"]);
    expect(sortSizes(["XXL", "xs", "One size", "M"])).toEqual([
      "xs",
      "M",
      "XXL",
      "One size",
    ]);
  });
});
