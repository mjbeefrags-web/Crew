import type { DemoOrder } from "../../domain/commerce";
import { editorials } from "../data/editorial";
import { useAllProducts } from "./catalog";

/** The pieces in these orders, as addresses, in the drop's own order.
 *  Cancelled orders don't count. */
export function worldsOf(
  orders: readonly Pick<DemoOrder, "lines" | "serverStatus">[],
  products: readonly { id: string; slug: string }[],
): string[] {
  const ids = new Set(
    orders
      .filter((order) => order.serverStatus !== "cancelled")
      .flatMap((order) => order.lines.map((line) => line.productId)),
  );
  const slugs = new Set(
    products.filter(({ id }) => ids.has(id)).map(({ slug }) => slug),
  );
  return editorials.map(({ slug }) => slug).filter((slug) => slugs.has(slug));
}

export function useWorldsOf(orders: readonly DemoOrder[]): string[] {
  return worldsOf(orders, useAllProducts().data ?? []);
}
