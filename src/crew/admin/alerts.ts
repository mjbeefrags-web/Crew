import type { AdminMessage, AdminOrder, StockReport } from "../../domain/admin";
import { cashToConfirm, missingCourier } from "./orders";
import { money, orderRef, plural } from "./format";
import type { IconName } from "./icons";

export type Alert = {
  key: string;
  icon: IconName;
  title: string;
  detail: string;
  to: string;
  /** When it happened. A standing condition, such as low stock, has none. */
  at?: string;
};

const DAY_MS = 86_400_000;

/**
 * The API stores no notifications, so these are read off what is true now:
 * new orders and messages with their times, then conditions that last until
 * someone deals with them.
 */
export function readAlerts(
  {
    open = [],
    delivered = [],
    messages = [],
    stock,
  }: {
    open?: readonly AdminOrder[];
    delivered?: readonly AdminOrder[];
    messages?: readonly AdminMessage[];
    stock?: StockReport;
  },
  now = Date.now(),
): Alert[] {
  const recent = (iso: string, days: number) =>
    now - Date.parse(iso) < days * DAY_MS;
  const events: Alert[] = [
    ...open
      .filter((o) => ["pending_payment", "confirmed"].includes(o.status))
      .slice(0, 8)
      .map((order) => ({
        key: `order-${order.id}`,
        icon: "orders" as const,
        title: `New order ${orderRef(order.id)}`,
        detail: `${money(order.totalMinor)}, waiting to be packed`,
        to: `/admin/orders?order=${encodeURIComponent(order.id)}`,
        at: order.createdAt,
      })),
    ...messages
      .filter((message) => recent(message.createdAt, 7))
      .slice(0, 5)
      .map((message) => ({
        key: `message-${message.id}`,
        icon: "inbox" as const,
        title: `Message from ${message.name || message.email}`,
        detail: message.topic || "No topic",
        to: "/admin/inbox",
        at: message.createdAt,
      })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const standing: Alert[] = [];
  const untracked = open.filter(missingCourier).length;
  if (untracked)
    standing.push({
      key: "courier",
      icon: "shipping",
      title: `${plural(untracked, "order")} without a Bosta number`,
      detail: "Packed or sent, with no tracking recorded",
      to: "/admin/shipping",
    });
  const cash = delivered.filter(cashToConfirm).length;
  if (cash)
    standing.push({
      key: "cash",
      icon: "done",
      title: `${plural(cash, "delivered order")} with cash to confirm`,
      detail: "Counted as revenue once you confirm it",
      to: "/admin/shipping",
    });
  if (stock?.out.length)
    standing.push({
      key: "stock",
      icon: "inventory",
      title: `${plural(stock.out.length, "size")} sold out`,
      detail: "Shoppers can’t order these",
      to: "/admin/inventory?show=out",
    });
  return [...events, ...standing];
}

const SEEN_KEY = "crew-admin-alerts-seen";

/** Which alerts are new is remembered per browser: the API has no read marks. */
export function readSeen(): string {
  try {
    return window.localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function markSeen(at = new Date().toISOString()): string {
  try {
    window.localStorage.setItem(SEEN_KEY, at);
  } catch {
    /* they will show as new again next time */
  }
  return at;
}

export const isNew = (alert: Alert, seen: string) =>
  Boolean(alert.at && alert.at > seen);
