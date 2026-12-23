import { describe, expect, it } from "vitest";
import type {
  AdminAuditEntry,
  AdminMessage,
  AdminOrder,
} from "../../domain/admin";
import { isNew, readAlerts } from "./alerts";
import { niceMax } from "./charts";
import { findInConsole } from "./find";
import { ago, change, csvCell, orderRef, problemText, slugify } from "./format";
import { opens, PLACES } from "./nav";
import {
  cashToConfirm,
  courierState,
  missingCourier,
  nextStatuses,
  orderTimeline,
} from "./orders";
import { replyLink } from "./pages/Inbox";
import { readQuery } from "./pages/Orders";
import { changesBetween, priceMinor } from "./pages/Products";

const UUID = "3f2b8c1a-0d4e-4f6a-9b7c-1234567890ab";
const order = (change: Partial<AdminOrder> = {}): AdminOrder => ({
  id: UUID,
  createdAt: "2026-11-20T10:00:00.000Z",
  email: "ada@example.com",
  currency: "EGP",
  status: "confirmed",
  paymentStatus: "pending",
  subtotalMinor: 100_000,
  deliveryMinor: 0,
  totalMinor: 100_000,
  items: [],
  ...change,
});
const entry = (change: Partial<AdminAuditEntry>): AdminAuditEntry => ({
  id: "log",
  actorRole: "owner",
  action: "order.status",
  resource: "order",
  resourceId: UUID,
  outcome: "success",
  metadata: {},
  createdAt: "2026-11-21T10:00:00.000Z",
  ...change,
});

describe("words and numbers", () => {
  it("compares with an earlier figure only when there is one", () => {
    expect(change(120, 100)).toBe("+20%");
    expect(change(80, 100)).toBe("−20%");
    expect(change(100, 100)).toBe("No change");
    expect(change(5, 0)).toBeUndefined();
  });

  it("keeps a spreadsheet from running what a customer typed", () => {
    for (const typed of ["=1+1", "+20100", "-2", "@SUM(A1)", "\t=1"])
      expect(csvCell(typed)).toBe(`"'${typed}"`);
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell(-5)).toBe('"-5"');
  });

  it("shortens long ids only, and reads times plainly", () => {
    expect(orderRef(UUID)).toBe("3F2B8C1A");
    expect(orderRef("SAMPLE-2-1")).toBe("SAMPLE-2-1");
    const now = Date.parse("2026-11-21T12:00:00Z");
    expect(ago("2026-11-21T11:59:50Z", now)).toBe("just now");
    expect(ago("2026-11-21T11:00:00Z", now)).toBe("1 hour ago");
    expect(ago("2026-11-18T12:00:00Z", now)).toBe("3 days ago");
    expect(ago("", now)).toBe("");
    expect(slugify("  Time Doesn't Exist! ")).toBe("time-doesn-t-exist");
  });

  it("explains a lost connection, and passes on what the API says", () => {
    expect(problemText(new TypeError("Failed to fetch"))).toMatch(
      /didn’t answer/,
    );
    expect(problemText(new Error("Not enough stock."))).toBe(
      "Not enough stock.",
    );
  });

  it("tops a chart with a round number whose half is round too", () => {
    expect([0, 3, 5, 37, 210, 3000].map(niceMax)).toEqual([
      4, 4, 6, 40, 400, 4000,
    ]);
  });
});

describe("orders", () => {
  it("offers only the moves the API accepts", () => {
    expect(nextStatuses("confirmed")).toEqual(["processing", "cancelled"]);
    expect(nextStatuses("processing")).toEqual(["shipped", "cancelled"]);
    expect(nextStatuses("shipped")).toEqual(["delivered"]);
    expect(nextStatuses("delivered")).toEqual([]);
    expect(nextStatuses("cancelled")).toEqual([]);
  });

  it("spots a missing Bosta number and unconfirmed cash", () => {
    expect(missingCourier(order({ status: "shipped" }))).toBe(true);
    expect(
      missingCourier(order({ status: "shipped", courierTracking: "12" })),
    ).toBe(false);
    expect(missingCourier(order())).toBe(false);
    expect(cashToConfirm(order({ status: "delivered" }))).toBe(true);
    expect(
      cashToConfirm(order({ status: "delivered", paymentStatus: "collected" })),
    ).toBe(false);
    expect(courierState("45")).toBe("Delivered");
    expect(courierState("99")).toBe("Bosta code 99");
  });

  it("builds a timeline from the log, and gives no time it doesn't know", () => {
    const steps = orderTimeline(order({ status: "delivered" }), [
      entry({ id: "2", metadata: { status_after: "shipped" } }),
      entry({
        id: "1",
        createdAt: "2026-11-20T12:00:00.000Z",
        metadata: { status_after: "processing" },
      }),
      entry({ id: "3", outcome: "denied", metadata: {} }),
      entry({ id: "4", resourceId: "another" }),
    ]);
    expect(steps.map((step) => step.name)).toEqual([
      "Placed",
      "Packing",
      "On its way",
      "Delivered",
    ]);
    expect(steps.at(-1)?.at).toBeUndefined();
  });

  it("reads filters from the address: digits are a phone, words an email", () => {
    const read = (query: string) => readQuery(new URLSearchParams(query));
    expect(read("q=%2B20 100 000&status=placed")).toMatchObject({
      phone: "+20100000",
      status: ["pending_payment", "confirmed"],
      page: 1,
    });
    expect(read("q=ada&page=3")).toMatchObject({ email: "ada", page: 3 });
    expect(read("status=nonsense&page=-4")).toMatchObject({
      status: [],
      page: 1,
    });
  });
});

describe("alerts", () => {
  const message: AdminMessage = {
    id: "m",
    name: "Noor",
    email: "noor@example.com",
    topic: "Sizing",
    message: "",
    createdAt: "2026-11-21T09:00:00.000Z",
  };

  it("puts events first, newest on top, then what still needs doing", () => {
    const alerts = readAlerts(
      {
        open: [order(), order({ id: "s", status: "shipped" })],
        delivered: [order({ status: "delivered" })],
        messages: [message, { ...message, id: "old", createdAt: "2026-01-01" }],
      },
      Date.parse("2026-11-21T10:00:00Z"),
    );
    expect(alerts.map((alert) => alert.key)).toEqual([
      "message-m",
      `order-${UUID}`,
      "courier",
      "cash",
    ]);
    expect(isNew(alerts[0], "2026-11-21T08:00:00.000Z")).toBe(true);
    expect(isNew(alerts[0], "2026-11-21T09:30:00.000Z")).toBe(false);
    // A lasting condition is never announced as new.
    expect(isNew(alerts[2], "")).toBe(false);
  });
});

describe("search and access", () => {
  const all = (permission: string) => Boolean(permission);
  const find = (typed: string, can = all, orders = [order()]) =>
    findInConsole(typed, { can, orders }).map((hit) => hit.name);

  it("finds pages by what they do, and orders by their short number", () => {
    expect(find("bosta")).toContain("Shipping");
    expect(find("3f2b8c1a")).toEqual(["Order 3F2B8C1A"]);
  });

  it("opens an exact order id, and hands an email to the full list", () => {
    expect(find(UUID, all, [])).toEqual(["Open order 3F2B8C1A"]);
    expect(find("nobody@example.com")).toEqual([
      "All orders matching “nobody@example.com”",
    ]);
  });

  it("offers a role only the pages it may open", () => {
    const support = ["orders.view", "customers.view", "content.view"];
    const can = (permission: string) => support.includes(permission);
    const names = PLACES.filter((place) => opens(place, can)).map(
      (place) => place.name,
    );
    expect(names).toContain("Orders");
    expect(names).not.toContain("Products");
    expect(names).not.toContain("Settings");
    expect(find("products", can)).toEqual([]);
  });
});

describe("editing a piece", () => {
  const draft = {
    name: "Hoodie",
    description: "",
    collection: "",
    imageUrl: "",
    price: "1000",
    onSale: true,
    featured: false,
    isNew: false,
    bestSeller: false,
  };

  it("reads a typed price, and refuses anything that isn't one", () => {
    expect(priceMinor("1,250.50")).toBe(125_050);
    expect(priceMinor("0")).toBe(0);
    for (const typed of ["", "abc", "-5", "1e999"])
      expect(priceMinor(typed)).toBeNull();
  });

  it("sends only what changed", () => {
    expect(changesBetween(draft, { ...draft, price: "1,000" })).toEqual({});
    expect(
      changesBetween(draft, { ...draft, price: "900", onSale: false }),
    ).toEqual({ priceMinor: 90_000, status: "draft" });
  });
});

describe("replying to a message", () => {
  it("can't have its address or subject broken by what someone typed", () => {
    const link = replyLink({
      id: "m",
      name: "",
      email: "a?bcc=x@example.com",
      topic: "Hi & bye?body=no",
      message: "",
      createdAt: "",
    });
    expect(link).toBe(
      "mailto:a%3Fbcc%3Dx@example.com?subject=Re%3A%20Hi%20%26%20bye%3Fbody%3Dno",
    );
  });
});
