import { describe, expect, it } from "vitest";
import { nextStop, placeOf, PLACES } from "./places";

describe("where the black hole takes you", () => {
  it("knows which place a page is", () => {
    expect(placeOf("/")?.name).toBe("Home");
    expect(placeOf("/shop/mind-01-psychedelic-hoodie")?.name).toBe("Shop");
    expect(placeOf("/shopping")).toBeUndefined();
  });

  it("goes round every browsing page once and comes home", () => {
    const seen: string[] = [];
    let at = "/";
    for (let i = 0; i < 5; i += 1) {
      seen.push(at);
      at = nextStop(at)!.to;
    }
    expect(at).toBe("/");
    expect(new Set(seen).size).toBe(5);
  });

  it("leaves people alone while they are buying or in their account", () => {
    for (const path of ["/cart", "/checkout", "/account/orders", "/privacy"])
      expect(nextStop(path)).toBeUndefined();
    expect(nextStop("/find-order")).toBeUndefined();
  });

  it("gives each place its own object", () => {
    expect(new Set(PLACES.map(({ thing }) => thing)).size).toBe(PLACES.length);
  });
});
