import { describe, expect, it } from "vitest";
import { worldsOf } from "./worldsOf";

const products = [
  { id: "a", slug: "mind-01-psychedelic-hoodie" },
  { id: "b", slug: "mind-03-psychedelic-hoodie" },
  { id: "c", slug: "something-else" },
];
const line = (productId: string) => ({
  productId,
  size: "M",
  color: "Black",
  quantity: 1,
});

describe("the worlds a customer owns", () => {
  it("counts each print once, in the drop's order", () => {
    expect(
      worldsOf(
        [{ lines: [line("b"), line("a")] }, { lines: [line("b"), line("c")] }],
        products,
      ),
    ).toEqual(["mind-01-psychedelic-hoodie", "mind-03-psychedelic-hoodie"]);
  });

  it("leaves out cancelled orders", () => {
    expect(
      worldsOf([{ lines: [line("a")], serverStatus: "cancelled" }], products),
    ).toEqual([]);
  });
});
