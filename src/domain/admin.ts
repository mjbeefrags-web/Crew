/** Shared admin domain model. All money values are integer minor units. */

export type AdminDataSource = "api" | "demo";
export type MetricRange = 7 | 30 | 90;

export type AdminOrderItem = {
  productId?: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceMinor: number;
};

/** Every order status the API writes. */
export type OrderStatus =
  | "pending_payment"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type AdminOrder = {
  id: string;
  createdAt: string;
  email: string;
  currency: string;
  status: string;
  paymentStatus: string;
  subtotalMinor: number;
  deliveryMinor: number;
  totalMinor: number;
  items: AdminOrderItem[];
  /** Courier contact number and Bosta tracking (empty until handed over). */
  phone?: string;
  courierTracking?: string;
  courierState?: string;
  /** The delivery address on one line, and the map pin as a Maps link. */
  deliverTo?: string;
  mapLink?: string;
};

export type AdminVariant = {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  category: string;
  collection: string;
  size: string;
  color: string;
  colorValue?: string;
  priceMinor: number;
  salePriceMinor?: number;
  stockQuantity: number;
};

export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  collection: string;
  currency: string;
  priceMinor: number;
  salePriceMinor?: number;
  /** On the public shop list right now. The admin list doesn't say. */
  onSale: boolean;
  /** Listed first in the shop. Read from the public list too. */
  featured: boolean;
  isNew: boolean;
  bestSeller: boolean;
  imageUrl: string;
  variants: AdminVariant[];
};

export type AdminPage<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminOrderQuery = {
  page?: number;
  pageSize?: number;
  status?: string | readonly string[];
  email?: string;
  phone?: string;
  from?: string;
  to?: string;
};

export type AdminCustomer = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  isActive: boolean;
};

export type AdminMessage = {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  createdAt: string;
};

export type AdminSubscriber = { id: string; email: string; createdAt: string };

export type AdminAuditEntry = {
  id: string;
  actorId?: string;
  actorRole: string;
  action: string;
  resource: string;
  resourceId: string;
  outcome: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type AdminGroup = {
  id: string;
  name: string;
  slug: string;
  description?: string;
};

export type AdminEventType =
  | "page_view"
  | "heartbeat"
  | "product_view"
  | "add_to_bag"
  | "drop_view"
  | "drop_colorway"
  | "drop_add"
  | "world_destination"
  | "search"
  | "fit_check"
  | "sound_opt_in";

export type AdminEvent = {
  id: string;
  type: AdminEventType;
  createdAt: string;
  productId?: string;
  productSlug?: string;
  sku?: string;
  dropSlug?: string;
  destination?: string;
  query?: string;
};

export type AdminLive = {
  generatedAt: string;
  activeUsers: number;
  eventsLast5m: number;
  eventsLast1h: number;
  topProductsNow: Array<{ slug: string; views: number }>;
};

/** One piece's visits against its orders. `orderedMinor` counts every order,
 *  paid or not, cancelled or not: that is how the API sums it. */
export type ProductAttention = {
  slug: string;
  name: string;
  views: number;
  adds: number;
  units: number;
  orderedMinor: number;
};

export type DayActivity = { date: string; views: number; adds: number };

/** Orders in a window, and whether the window is complete. */
export type OrderWindow = { orders: AdminOrder[]; total: number };

export type TimePoint = {
  date: string;
  label: string;
  revenueMinor: number;
  orders: number;
  units: number;
};

export type BreakdownRow = {
  key: string;
  label: string;
  revenueMinor: number;
  units: number;
  count: number;
};

export type DropRow = {
  slug: string;
  productSlug: string;
  name: string;
  views: number;
  adds: number;
  units: number;
  revenueMinor: number;
};

export type AdminTip = {
  tone: "good" | "watch" | "action";
  title: string;
  body: string;
  /** Where in the console to act on it. */
  to?: string;
};

export type SalesTotals = {
  revenueMinor: number;
  orders: number;
  paidOrders: number;
  aovMinor: number;
  units: number;
  customers: number;
  repeatCustomers: number;
  cancelled: number;
  cancelledMinor: number;
  awaitingCash: number;
  awaitingCashMinor: number;
};

export type SalesReport = {
  rangeDays: MetricRange;
  now: SalesTotals;
  previous: SalesTotals;
  trend: TimePoint[];
  products: BreakdownRow[];
  sizes: BreakdownRow[];
  colors: BreakdownRow[];
  topCustomers: {
    email: string;
    orders: number;
    revenueMinor: number;
    lastOrderAt: string;
  }[];
};

export type StockReport = {
  units: number;
  valueMinor: number;
  low: AdminVariant[];
  out: AdminVariant[];
};

export type ServerMetrics = {
  days: number;
  generatedAt: string;
  assumptions: Record<string, string | number | boolean>;
  formulas: Record<string, string>;
  kpis: Record<string, number>;
  /** Paid revenue and orders per calendar month, over twice the range. */
  months: BreakdownRow[];
};

export type ServiceState =
  | "healthy"
  | "draining"
  | "inline"
  | "degraded"
  | "unavailable"
  | "not_configured";

export type SystemStatus = {
  environment: string;
  services: Record<string, { status: ServiceState | string; mode?: string }>;
  warnings: { code: string; message: string }[];
  checkedAt: string;
};

export type AiRecommendation = {
  title: string;
  detail: string;
  priority: "high" | "medium" | "low";
  horizon: string;
  evidence: string;
};

export type AiSource = {
  title: string;
  excerpt: string;
};

export type AiAdvice = {
  provider: string;
  summary: string;
  recommendations: AiRecommendation[];
  sources: AiSource[];
};
