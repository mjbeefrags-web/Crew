import type {
  AdminCustomer,
  AdminOrder,
  AdminProduct,
} from "../../domain/admin";
import { displayName, money, orderRef } from "./format";
import type { IconName } from "./icons";
import { opens, PLACES } from "./nav";
import { statusName } from "./orders";

export type Hit = {
  key: string;
  icon: IconName;
  name: string;
  detail: string;
  to: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PER_KIND = 5;

/**
 * Finds pages, pieces, customers and orders. Orders match among those already
 * loaded; for an email or phone the API can search every order, so the last
 * result hands the words over to the order list.
 */
export function findInConsole(
  typed: string,
  {
    can,
    products = [],
    customers = [],
    orders = [],
  }: {
    can: (permission: string) => boolean;
    products?: readonly AdminProduct[];
    customers?: readonly AdminCustomer[];
    orders?: readonly AdminOrder[];
  },
): Hit[] {
  const query = typed.trim().toLowerCase();
  const has = (...words: (string | undefined)[]) =>
    words.join(" ").toLowerCase().includes(query);

  const places = PLACES.filter((place) => opens(place, can));
  const pages: Hit[] = (
    query ? places.filter((place) => has(place.name, place.also)) : places
  ).map((place) => ({
    key: place.to,
    icon: place.icon,
    name: place.name,
    detail: "Page",
    to: place.to,
  }));
  if (!query) return pages;

  const found: Hit[] = [
    ...orders
      .filter((order) =>
        has(order.id, orderRef(order.id), order.email, order.phone),
      )
      .slice(0, PER_KIND)
      .map((order) => ({
        key: `order-${order.id}`,
        icon: "orders" as const,
        name: `Order ${orderRef(order.id)}`,
        detail: `${order.email}, ${money(order.totalMinor)}, ${statusName(order.status).toLowerCase()}`,
        to: `/admin/orders?order=${encodeURIComponent(order.id)}`,
      })),
    ...products
      .filter((product) =>
        has(product.name, product.slug, ...product.variants.map((v) => v.sku)),
      )
      .slice(0, PER_KIND)
      .map((product) => ({
        key: `piece-${product.id}`,
        icon: "products" as const,
        name: displayName(product.name),
        detail: product.onSale ? "Piece, on sale" : "Piece, not on sale",
        to: can("products.view")
          ? `/admin/products?piece=${encodeURIComponent(product.id)}`
          : "/admin/inventory",
      })),
    ...customers
      .filter((customer) =>
        has(`${customer.firstName} ${customer.lastName}`, customer.email),
      )
      .slice(0, PER_KIND)
      .map((customer) => ({
        key: `customer-${customer.id}`,
        icon: "customers" as const,
        name:
          `${customer.firstName} ${customer.lastName}`.trim() || customer.email,
        detail: customer.email,
        to: `/admin/customers?customer=${encodeURIComponent(customer.id)}`,
      })),
  ];
  if (can("orders.view") && query.length > 2) {
    if (UUID.test(query)) {
      if (!found.some((hit) => hit.key === `order-${query}`))
        found.unshift({
          key: "order-exact",
          icon: "orders",
          name: `Open order ${orderRef(query)}`,
          detail: query,
          to: `/admin/orders?order=${query}`,
        });
    } else if (/@|^\+?[\d\s]{4,}$/.test(query)) {
      found.push({
        key: "order-list",
        icon: "search",
        name: `All orders matching “${typed.trim()}”`,
        detail: "Searches every order by email or phone",
        to: `/admin/orders?q=${encodeURIComponent(typed.trim())}`,
      });
    }
  }
  return [...pages, ...found];
}
