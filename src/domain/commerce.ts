export type CartLine = {
  productId: string;
  size: string;
  color: string;
  quantity: number;
  sku?: string;
  serverLineId?: string;
};

/** An order line; name and unit price are present when the API returns them. */
export type OrderLine = CartLine & { name?: string; unitPrice?: number };

export type DemoOrder = {
  id: string;
  createdAt: string;
  email: string;
  lines: readonly OrderLine[];
  subtotal: number;
  delivery: number;
  discount: number;
  total: number;
  currency: string;
  paymentMethod: "cash-on-delivery";
  status: "demo-confirmed";
  /** The order status as the API reports it (pending, confirmed, shipped…). */
  serverStatus?: string;
  /** The number the courier calls (API orders). */
  phone?: string;
  /** Where it is going, as printed lines (API orders). */
  address?: readonly string[];
  /** The courier's tracking number, once the order is with Bosta. */
  courierTracking?: string;
  /** Checkout answered with an order an earlier try had already placed. */
  alreadyPlaced?: boolean;
};

export type ContactSubmission = {
  name: string;
  email: string;
  topic: string;
  message: string;
};
export type CartTotals = {
  subtotal: number;
  delivery: number;
  discount: number;
  total: number;
  currency: string;
  promotionAccepted: boolean;
};

export interface CommerceService {
  createDemoOrder(
    order: Omit<DemoOrder, "id" | "createdAt" | "status">,
  ): Promise<DemoOrder>;
  listDemoOrders(): Promise<readonly DemoOrder[]>;
  getDemoOrder(id: string): Promise<DemoOrder | null>;
  calculateCartTotals(
    lines: readonly CartLine[],
    products: readonly import("./product").Product[],
    promotionCode?: string,
  ): CartTotals;
  submitNewsletter(
    email: string,
  ): Promise<{ accepted: true; previewOnly: true }>;
  submitContact(
    message: ContactSubmission,
  ): Promise<{ accepted: true; previewOnly: true }>;
}
