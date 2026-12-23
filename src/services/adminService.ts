import type {
  AdminAuditEntry,
  AdminCustomer,
  AdminDataSource,
  AdminEvent,
  AdminGroup,
  AdminLive,
  AdminMessage,
  AdminOrder,
  AdminOrderQuery,
  AdminPage,
  AdminProduct,
  AdminSubscriber,
  AiAdvice,
  DayActivity,
  OrderWindow,
  ProductAttention,
  ServerMetrics,
  SystemStatus,
} from "../domain/admin";

export type NewProduct = {
  slug: string;
  name: string;
  category: string;
  collection: string;
  description: string;
  priceMinor: number;
  stockQuantity: number;
  imageUrl: string;
  sizes: string[];
  colors: Array<{ name: string; value: string }>;
  featured: boolean;
  publish: boolean;
};

/** The product fields the API lets the console change. */
export type ProductChanges = Partial<{
  name: string;
  description: string;
  collection: string;
  imageUrl: string;
  /** Applied to every size and colour of the piece. */
  priceMinor: number;
  status: "active" | "draft" | "archived";
  featured: boolean;
  isNew: boolean;
  bestSeller: boolean;
}>;

/** An admin's own AI model, kept in their browser only. */
export type OwnModel = { url: string; key: string; model: string };

/** Order status transitions the backend permits from `AdminOrderStatusIn`. */
export type OrderStatusChange =
  "processing" | "shipped" | "delivered" | "cancelled";

/**
 * One adapter shape for demo and API modes; no silent fallback between them.
 * Each read is its own request, so a role that may not see customers still
 * gets its orders.
 */
export interface AdminService {
  readonly source: AdminDataSource;

  /** Paged, filterable order list, newest first. */
  orders(query?: AdminOrderQuery): Promise<AdminPage<AdminOrder>>;
  order(id: string): Promise<AdminOrder>;
  /** Every order placed in the last `days` days (up to 1,500). */
  ordersSince(days: number): Promise<OrderWindow>;
  /** Move an order forward, or cancel it and return its stock. */
  setOrderStatus(id: string, status: OrderStatusChange): Promise<AdminOrder>;
  /** Record that the cash on delivery was collected. Idempotent. */
  markPaymentCollected(id: string): Promise<AdminOrder>;

  /** `full` needs products.view; without it only pieces on sale come back. */
  products(full: boolean): Promise<AdminProduct[]>;
  createProduct(input: NewProduct): Promise<void>;
  updateProduct(id: string, changes: ProductChanges): Promise<void>;
  archiveProduct(id: string): Promise<void>;
  uploadImage(filename: string, dataUrl: string): Promise<string>;
  adjustStock(variantId: string, delta: number, reason: string): Promise<void>;
  categories(): Promise<AdminGroup[]>;
  collections(): Promise<AdminGroup[]>;
  createCategory(input: { name: string; slug: string }): Promise<void>;
  createCollection(input: {
    name: string;
    slug: string;
    description: string;
  }): Promise<void>;

  customers(): Promise<AdminPage<AdminCustomer>>;
  setCustomerActive(id: string, active: boolean): Promise<void>;
  setCustomerRole(id: string, role: string): Promise<void>;
  messages(page: number): Promise<AdminPage<AdminMessage>>;
  subscribers(page: number): Promise<AdminPage<AdminSubscriber>>;

  live(): Promise<AdminLive>;
  attention(days: number): Promise<ProductAttention[]>;
  activity(days: number): Promise<DayActivity[]>;
  events(days: number): Promise<AdminEvent[]>;
  metrics(days: number): Promise<ServerMetrics>;
  advise(
    signals: Record<string, unknown>,
    question?: string,
    model?: OwnModel,
  ): Promise<AiAdvice>;

  audit(page: number, pageSize: number): Promise<AdminPage<AdminAuditEntry>>;
  system(): Promise<SystemStatus>;
}
