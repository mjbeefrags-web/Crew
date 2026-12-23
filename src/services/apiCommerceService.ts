import type { CartLine, DemoOrder } from "../domain/commerce";
import { ApiError, apiRequest } from "./apiClient";

type ApiCart = {
  id: string | null;
  items: {
    id: string;
    product_id: string;
    sku: string;
    product_name: string;
    image_url: string;
    size: string;
    color: string;
    quantity: number;
    unit_price_minor: number;
    currency: string;
  }[];
  subtotal_minor: number;
  currency: string;
};
type Shipping = {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  region?: string;
  postal_code?: string;
  country_code: string;
  /** The checkout map pin, when the customer dropped one. */
  latitude?: number;
  longitude?: number;
};
type ApiOrder = {
  id: string;
  created_at: string;
  status: string;
  email: string;
  phone?: string;
  currency: string;
  subtotal_minor: number;
  delivery_minor: number;
  total_minor: number;
  payment_status: string;
  shipping_address?: Record<string, string | null>;
  courier_tracking?: string;
  already_placed?: boolean;
  items: {
    product_name: string;
    sku: string;
    size: string;
    color: string;
    unit_price_minor: number;
    quantity: number;
  }[];
};

export function mapApiCart(cart: ApiCart): CartLine[] {
  return cart.items.map((item) => ({
    productId: item.product_id,
    size: item.size,
    color: item.color,
    quantity: item.quantity,
    sku: item.sku,
    serverLineId: item.id,
  }));
}

function mapOrder(order: ApiOrder): DemoOrder {
  return {
    id: order.id,
    createdAt: order.created_at,
    email: order.email,
    lines: order.items.map((item) => ({
      productId: item.sku.split("-").slice(0, -2).join("-"),
      size: item.size,
      color: item.color,
      quantity: item.quantity,
      sku: item.sku,
      name: item.product_name,
      unitPrice: item.unit_price_minor / 100,
    })),
    subtotal: order.subtotal_minor / 100,
    delivery: order.delivery_minor / 100,
    discount: 0,
    total: order.total_minor / 100,
    currency: order.currency,
    paymentMethod: "cash-on-delivery",
    status: "demo-confirmed",
    serverStatus: order.status,
    phone: order.phone || undefined,
    address: addressLines(order.shipping_address),
    courierTracking: order.courier_tracking || undefined,
    alreadyPlaced: order.already_placed || undefined,
  };
}

/** The delivery address as printed lines (street, flat, city and region). */
function addressLines(
  address?: Record<string, string | null>,
): string[] | undefined {
  if (!address) return undefined;
  const get = (key: string) => (address[key] ?? "").trim();
  // "Cairo, Cairo" reads as a mistake: the governorate only when it differs.
  const region = get("region") === get("city") ? "" : get("region");
  const place = [get("city"), region].filter(Boolean).join(", ");
  const lines = [get("address_line1"), get("address_line2"), place].filter(
    Boolean,
  );
  return lines.length ? lines : undefined;
}

/** "Not found" is an answer, not a failure. A bad id (422) is not found too. */
async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && [404, 422].includes(error.status))
      return null;
    throw error;
  }
}

export const apiCommerceService = {
  async getCart(): Promise<CartLine[]> {
    return mapApiCart(await apiRequest<ApiCart>("/api/v1/cart"));
  },
  async clearCart(): Promise<CartLine[]> {
    return mapApiCart(
      await apiRequest<ApiCart>("/api/v1/cart", { method: "DELETE" }),
    );
  },
  async addCartLine(line: CartLine): Promise<CartLine[]> {
    const cart = await apiRequest<ApiCart>("/api/v1/cart/items", {
      method: "POST",
      body: JSON.stringify({
        product_id: line.productId,
        size: line.size,
        color: line.color,
        quantity: line.quantity,
      }),
    });
    return mapApiCart(cart);
  },
  async setCartLineQuantity(
    line: CartLine,
    quantity: number,
  ): Promise<CartLine[]> {
    if (!line.serverLineId)
      throw new Error(
        "This cart line is no longer available. Refresh the cart and try again.",
      );
    const cart = await apiRequest<ApiCart>(
      `/api/v1/cart/items/${line.serverLineId}`,
      { method: "PATCH", body: JSON.stringify({ quantity }) },
    );
    return mapApiCart(cart);
  },
  async removeCartLine(line: CartLine): Promise<CartLine[]> {
    if (!line.serverLineId)
      throw new Error(
        "This cart line is no longer available. Refresh the cart and try again.",
      );
    const cart = await apiRequest<ApiCart>(
      `/api/v1/cart/items/${line.serverLineId}`,
      { method: "DELETE" },
    );
    return mapApiCart(cart);
  },
  async getWishlist(): Promise<string[]> {
    return apiRequest<string[]>("/api/v1/wishlist");
  },
  async setWishlist(productId: string, saved: boolean): Promise<string[]> {
    await apiRequest<void>(`/api/v1/wishlist/${productId}`, {
      method: saved ? "PUT" : "DELETE",
    });
    return this.getWishlist();
  },
  async checkout(
    lines: readonly CartLine[],
    shipping: Shipping,
    deliveryMethod: "standard" | "express",
    paymentMethod: "cash-on-delivery",
    /** The same key for every try at this order (lib/checkoutAttempt.ts). */
    key: string,
    /** What the page showed; the API refuses to place it at another total. */
    expectedTotalMinor: number,
  ): Promise<DemoOrder> {
    const order = await apiRequest<ApiOrder>("/api/v1/checkout", {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: JSON.stringify({
        lines: lines.map(({ productId, size, color, quantity }) => ({
          product_id: productId,
          size,
          color,
          quantity,
        })),
        shipping,
        delivery_method: deliveryMethod,
        payment_method: paymentMethod,
        expected_total_minor: expectedTotalMinor,
      }),
    });
    return mapOrder(order);
  },
  /** The order an unanswered try placed, or null when it placed none. */
  async findAttempt(key: string): Promise<DemoOrder | null> {
    return orNull(
      apiRequest<ApiOrder>("/api/v1/checkout/attempt", {
        headers: { "Idempotency-Key": key },
      }).then(mapOrder),
    );
  },
  /** `key` is the code from the order's email, which opens it anywhere. */
  async getOrder(id: string, key = ""): Promise<DemoOrder | null> {
    return orNull(
      apiRequest<ApiOrder>(`/api/v1/orders/${encodeURIComponent(id)}`, {
        headers: key ? { "X-Order-Key": key } : {},
      }).then(mapOrder),
    );
  },
  async findOrder(
    reference: string,
    phone: string,
  ): Promise<{ id: string; key: string } | null> {
    return orNull(
      apiRequest<{ id: string; key: string }>("/api/v1/orders/find", {
        method: "POST",
        body: JSON.stringify({ reference, phone }),
      }),
    );
  },
  async unsubscribe(token: string): Promise<void> {
    await apiRequest("/api/v1/newsletter/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
  async listOrders(): Promise<DemoOrder[]> {
    return (await apiRequest<ApiOrder[]>("/api/v1/orders")).map(mapOrder);
  },
  async submitNewsletter(email: string): Promise<void> {
    await apiRequest("/api/v1/newsletter", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },
  async submitContact(message: {
    name: string;
    email: string;
    topic: string;
    message: string;
  }): Promise<void> {
    await apiRequest("/api/v1/contact", {
      method: "POST",
      body: JSON.stringify(message),
    });
  },
};
