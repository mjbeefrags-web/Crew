import type { DemoOrder } from "../domain/commerce";

export type FulfillmentStatus =
  "not_configured" | "sending" | "sent" | "failed";

export type FulfillmentReceipt = {
  orderId: string;
  email: string;
  createdAt: string;
  currency: string;
  total: number;
  paymentMethod: string;
  items: Array<{
    productId: string;
    sku?: string;
    name?: string;
    size: string;
    color: string;
    quantity: number;
  }>;
};

/**
 * Pluggable hand-off for confirmed orders.
 *
 * The post-office API is not supplied yet. Set VITE_FULFILLMENT_ENDPOINT to a
 * server-side proxy that holds the real credential — never put an API key in
 * a browser bundle. Until then the adapter is a no-op and the receipt marks
 * the order as a local preview.
 */
export function fulfillmentEndpoint(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return (env.VITE_FULFILLMENT_ENDPOINT ?? "").replace(/\/$/, "");
}

export async function sendOrderToFulfillment(
  order: DemoOrder,
): Promise<FulfillmentStatus> {
  const endpoint = fulfillmentEndpoint();
  if (!endpoint) return "not_configured";

  const payload: FulfillmentReceipt = {
    orderId: order.id,
    email: order.email,
    createdAt: order.createdAt,
    currency: order.currency,
    total: order.total,
    paymentMethod: order.paymentMethod,
    items: order.lines.map((line) => ({
      productId: line.productId,
      sku: line.sku,
      size: line.size,
      color: line.color,
      quantity: line.quantity,
    })),
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
