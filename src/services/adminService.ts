import type {
  AdminData,
  AdminOrder,
  AdminOrderQuery,
  AdminPage,
  AiAdvice,
  ServerMetrics,
} from "../domain/admin";

export type NewProduct = {
  slug: string;
  name: string;
  category: string;
  collection: string;
  description?: string;
  priceMinor: number;
  stockQuantity: number;
  imageUrl?: string;
  sizes: string[];
  colors: Array<{ name: string; value: string }>;
};

/** An admin's own AI model, kept in their browser only. */
export type OwnModel = { url: string; key: string; model: string };

/** One adapter shape for demo and API modes; no silent fallback between them. */
export interface AdminService {
  load(): Promise<AdminData>;
  metrics(days: number): Promise<ServerMetrics>;
  advise(
    signals: Record<string, unknown>,
    question?: string,
    model?: OwnModel,
  ): Promise<AiAdvice>;
  createProduct(input: NewProduct): Promise<void>;
  archiveProduct(id: string): Promise<void>;
  uploadImage(filename: string, dataUrl: string): Promise<string>;
  /** Paged, filterable order list from the admin API. */
  orders(query?: AdminOrderQuery): Promise<AdminPage<AdminOrder>>;
  /** One order with its items and payment state. */
  order(id: string): Promise<AdminOrder>;
  /** Advance fulfilment (processing → shipped → delivered) or cancel + restock. */
  setOrderStatus(id: string, status: OrderStatusChange): Promise<AdminOrder>;
  /** Cash-on-delivery reconciliation: record that cash was collected. Idempotent. */
  markPaymentCollected(id: string): Promise<AdminOrder>;
}

/** Order status transitions the backend permits from `AdminOrderStatusIn`. */
export type OrderStatusChange =
  "processing" | "shipped" | "delivered" | "cancelled";
