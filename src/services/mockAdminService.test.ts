import { beforeEach, describe, expect, it } from "vitest";
import { mockAdminService as demo, resetDemo } from "./mockAdminService";

beforeEach(() => {
  window.localStorage.clear();
  resetDemo();
});

const firstWith = async (status: string) =>
  (await demo.orders({ status })).items[0];

describe("the demo console", () => {
  it("labels every order and person as a sample, newest first", async () => {
    const { items } = await demo.orders({ pageSize: 50 });
    expect(items.every((order) => order.id.startsWith("SAMPLE-"))).toBe(true);
    expect(items.every((o) => o.email.endsWith("@example.com"))).toBe(true);
    const times = items.map((order) => order.createdAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it("only allows the moves the API allows", async () => {
    const placed = await firstWith("confirmed");
    await expect(demo.setOrderStatus(placed.id, "delivered")).rejects.toThrow(
      /not allowed/,
    );
    const packing = await demo.setOrderStatus(placed.id, "processing");
    expect(packing.status).toBe("processing");
    const log = await demo.audit(1, 5);
    expect(log.items[0]).toMatchObject({
      action: "order.status",
      resourceId: placed.id,
    });
  });

  it("puts the pieces back in stock when an order is cancelled", async () => {
    const placed = await firstWith("confirmed");
    const stockOf = async () =>
      (await demo.products(true))
        .flatMap((product) => product.variants)
        .find((variant) => variant.sku === placed.items[0].sku)!.stockQuantity;
    const before = await stockOf();
    const cancelled = await demo.setOrderStatus(placed.id, "cancelled");
    expect(cancelled.paymentStatus).toBe("no_charge");
    expect(await stockOf()).toBe(before + placed.items[0].quantity);
  });

  it("refuses to take stock below zero", async () => {
    const [variant] = (await demo.products(true))[0].variants;
    await expect(
      demo.adjustStock(variant.id, -variant.stockQuantity - 1, "Count"),
    ).rejects.toThrow(/below zero/);
  });

  it("invents no server status", async () => {
    await expect(demo.system()).rejects.toThrow();
  });
});
