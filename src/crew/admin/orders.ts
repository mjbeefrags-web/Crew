import type {
  AdminAuditEntry,
  AdminOrder,
  OrderStatus,
} from "../../domain/admin";
import type { OrderStatusChange } from "../../services/adminService";
import { isAwaitingCash } from "../../services/adminAnalytics";

/** An order's words. "Placed" covers both states checkout can write. */
export const STATUS_NAME: Record<OrderStatus, string> = {
  pending_payment: "Placed",
  confirmed: "Placed",
  processing: "Packing",
  shipped: "On its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const statusName = (status: string) =>
  STATUS_NAME[status as OrderStatus] ?? status.replaceAll("_", " ");

/** The path every order takes, with the statuses that sit at each step. */
export const STEPS = [
  { key: "placed", name: "Placed", statuses: ["pending_payment", "confirmed"] },
  { key: "packing", name: "Packing", statuses: ["processing"] },
  { key: "shipped", name: "On its way", statuses: ["shipped"] },
  { key: "delivered", name: "Delivered", statuses: ["delivered"] },
] as const;

export const OPEN_STATUSES = [
  "pending_payment",
  "confirmed",
  "processing",
  "shipped",
] as const;

export const PAYMENT_NAME: Record<string, string> = {
  pending: "Cash on delivery",
  collected: "Cash collected",
  succeeded: "Paid",
  paid: "Paid",
  no_charge: "Nothing charged",
  refunded_mock: "Refund owed",
};

export const paymentName = (status: string) =>
  PAYMENT_NAME[status] ?? status.replaceAll("_", " ");

export const ACTION_NAME: Record<OrderStatusChange, string> = {
  processing: "Start packing",
  shipped: "Mark as sent",
  delivered: "Mark as delivered",
  cancelled: "Cancel order",
};

/** The moves the API allows from each status (backend/app/api/admin.py). */
export function nextStatuses(status: string): OrderStatusChange[] {
  switch (status) {
    case "pending_payment":
    case "confirmed":
      return ["processing", "cancelled"];
    case "processing":
      return ["shipped", "cancelled"];
    case "shipped":
      return ["delivered"];
    default:
      return [];
  }
}

/**
 * Bosta's own words where the shop knows them: the codes its webhook acts on
 * (backend/app/integrations/bosta.py). Any other code shows as it arrived.
 */
export function courierState(state: string | undefined): string {
  if (!state) return "";
  if (state === "created") return "Booked";
  if (state === "41") return "Out for delivery";
  if (state === "45") return "Delivered";
  return /^\d+$/.test(state) ? `Bosta code ${state}` : state;
}

/** Sent, or packed and waiting, with no Bosta number on it. */
export const missingCourier = (order: AdminOrder) =>
  ["processing", "shipped"].includes(order.status) && !order.courierTracking;

/** Delivered, but the cash isn't recorded as collected yet. */
export const cashToConfirm = (order: AdminOrder) =>
  order.status === "delivered" && isAwaitingCash(order);

export type TimelineStep = {
  key: string;
  name: string;
  status?: string;
  at?: string;
  by?: string;
};

/**
 * What happened to an order, from the activity log. The courier's own updates
 * aren't logged, so the present status is added without a time when no entry
 * explains it.
 */
export function orderTimeline(
  order: AdminOrder,
  audit: readonly AdminAuditEntry[],
): TimelineStep[] {
  const steps: TimelineStep[] = audit
    .filter(
      (entry) =>
        entry.outcome === "success" &&
        ((entry.action === "order.status" && entry.resourceId === order.id) ||
          (entry.action === "payment.collected" &&
            entry.metadata.order_id === order.id)),
    )
    .map((entry) => {
      const status = String(entry.metadata.status_after ?? "");
      return {
        key: entry.id,
        name:
          entry.action === "payment.collected"
            ? "Cash collected"
            : statusName(status),
        ...(entry.action === "order.status" ? { status } : {}),
        at: entry.createdAt,
        by: entry.actorId ?? entry.actorRole,
      };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
  const placed: TimelineStep = {
    key: "placed",
    name: "Placed",
    status: "confirmed",
    at: order.createdAt,
  };
  const known =
    ["pending_payment", "confirmed"].includes(order.status) ||
    steps.some((step) => step.status === order.status);
  return [
    placed,
    ...steps,
    ...(known
      ? []
      : [
          {
            key: "now",
            name: statusName(order.status),
            status: order.status,
          },
        ]),
  ];
}
