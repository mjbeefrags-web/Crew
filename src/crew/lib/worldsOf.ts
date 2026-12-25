import type { DemoOrder } from "../../domain/commerce";
import { editorials } from "../data/editorial";
import { useAllProducts } from "./catalog";

/** The pieces in these orders, as addresses, in the drop's own order.
 *  Cancelled orders don't count. */
export function worldsOf(
  orders: readonly Pick<DemoOrder, "lines" | "serverStatus">[],
  products: readonly {
    id: string;
    slug: string;
    variants?: readonly { sku: string }[];
  }[],
): string[] {
  const lines = orders
    .filter((order) => order.serverStatus !== "cancelled")
    .flatMap((order) => order.lines);
  const ids = new Set(lines.map((line) => line.productId));
  // The shop's own orders name the piece by its stock code, not its id.
  const codes = new Set(lines.flatMap((line) => line.sku ?? []));
  const slugs = new Set(
    products
      .filter(
        ({ id, variants }) =>
          ids.has(id) || variants?.some(({ sku }) => codes.has(sku)),
      )
      .map(({ slug }) => slug),
  );
  return editorials.map(({ slug }) => slug).filter((slug) => slugs.has(slug));
}

export function useWorldsOf(orders: readonly DemoOrder[]): string[] {
  return worldsOf(orders, useAllProducts().data ?? []);
}
