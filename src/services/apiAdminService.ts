import type {
  AdminCustomer,
  AdminData,
  AdminEvent,
  AdminOrder,
  AdminOrderQuery,
  AdminPage,
  AdminProduct,
  AiAdvice,
  ServerMetrics,
} from "../domain/admin";
import type { AdminService, NewProduct } from "./adminService";
import { apiRequest } from "./apiClient";

type RawOrderItem = {
  product_name?: string;
  sku?: string;
  size?: string;
  color?: string;
  unit_price_minor?: number;
  quantity?: number;
};
type RawOrder = {
  id?: string;
  phone?: string;
  courier_tracking?: string;
  courier_state?: string;
  shipping_address?: Record<string, unknown>;
  created_at?: string;
  status?: string;
  email?: string;
  currency?: string;
  subtotal_minor?: number;
  delivery_minor?: number;
  total_minor?: number;
  payment_status?: string;
  items?: RawOrderItem[];
};
type RawVariant = {
  id?: string;
  sku?: string;
  size?: string;
  color?: string;
  price_minor?: number;
  stock_quantity?: number;
};
type RawProduct = {
  id?: string;
  slug?: string;
  name?: string;
  category?: string;
  collection?: string;
  currency?: string;
  price?: number;
  salePrice?: number | null;
  imageUrl?: string;
  isNew?: boolean;
  bestSeller?: boolean;
  isPreviewData?: boolean;
  variants?: RawVariant[];
  status?: string;
};
type RawCustomer = {
  id?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  is_active?: boolean;
  created_at?: string;
};

type RawPage<T> = {
  items?: T[];
  total?: number;
  page?: number;
  page_size?: number;
};

/** Admin list endpoints return {items,total,page,page_size}; stay tolerant of bare arrays. */
function normalizePage<T>(
  raw: RawPage<T> | T[],
  fallbackPage = 1,
  fallbackSize = 200,
): AdminPage<T> {
  const items = Array.isArray(raw) ? raw : (raw.items ?? []);
  return {
    items,
    total: Array.isArray(raw) ? items.length : (raw.total ?? items.length),
    page: Array.isArray(raw) ? fallbackPage : (raw.page ?? fallbackPage),
    pageSize: Array.isArray(raw)
      ? fallbackSize
      : (raw.page_size ?? fallbackSize),
  };
}

function orderQuery(query: AdminOrderQuery = {}): string {
  const params = new URLSearchParams();
  params.set("page", String(query.page ?? 1));
  params.set("page_size", String(query.pageSize ?? 25));
  if (query.status) params.set("status", query.status);
  if (query.email?.trim()) params.set("email", query.email.trim());
  if (query.phone?.trim()) params.set("phone", query.phone.trim());
  if (query.from) params.set("from_date", query.from);
  if (query.to) params.set("to_date", query.to);
  return params.toString();
}

const text = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : fallback;
const number = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** Where the order goes, and the customer's map pin if they dropped one. */
function shipTo(address: Record<string, unknown> | undefined) {
  if (!address) return {};
  const lat = number(address.latitude, NaN);
  const lng = number(address.longitude, NaN);
  return {
    deliverTo: [
      address.address_line1,
      address.address_line2,
      address.city,
      address.region,
    ]
      .map((part) => text(part).trim())
      .filter(Boolean)
      .join(", "),
    mapLink:
      Number.isFinite(lat) && Number.isFinite(lng)
        ? `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`
        : undefined,
  };
}

function normalizeOrder(raw: RawOrder): AdminOrder {
  return {
    id: text(raw.id),
    createdAt: text(raw.created_at, new Date(0).toISOString()),
    email: text(raw.email),
    currency: text(raw.currency, "USD"),
    status: text(raw.status),
    paymentStatus: text(raw.payment_status),
    subtotalMinor: number(raw.subtotal_minor),
    deliveryMinor: number(raw.delivery_minor),
    totalMinor: number(raw.total_minor),
    phone: text(raw.phone),
    courierTracking: text(raw.courier_tracking),
    courierState: text(raw.courier_state),
    ...shipTo(raw.shipping_address),
    items: (raw.items ?? []).map((item) => ({
      productName: text(item.product_name, "Product"),
      sku: text(item.sku),
      size: text(item.size),
      color: text(item.color),
      quantity: number(item.quantity, 1),
      unitPriceMinor: number(item.unit_price_minor),
    })),
  };
}

function normalizeProduct(raw: RawProduct): AdminProduct {
  const priceMinor = Math.round(number(raw.price) * 100);
  const variants = (raw.variants ?? []).map((variant, index) => ({
    id: text(variant.id, `variant-${index}`),
    productId: text(raw.id),
    sku: text(variant.sku),
    productName: text(raw.name, "Product"),
    category: text(raw.category),
    collection: text(raw.collection),
    size: text(variant.size),
    color: text(variant.color),
    priceMinor: number(variant.price_minor, priceMinor),
    stockQuantity: number(variant.stock_quantity),
  }));
  return {
    id: text(raw.id),
    slug: text(raw.slug),
    name: text(raw.name, "Product"),
    category: text(raw.category),
    collection: text(raw.collection),
    currency: text(raw.currency, "USD"),
    priceMinor,
    ...(typeof raw.salePrice === "number"
      ? { salePriceMinor: Math.round(raw.salePrice * 100) }
      : {}),
    status: text(raw.status, raw.isPreviewData ? "preview" : "active"),
    isNew: raw.isNew === true,
    bestSeller: raw.bestSeller === true,
    imageUrl: text(raw.imageUrl),
    variants,
  };
}

function normalizeCustomer(raw: RawCustomer): AdminCustomer {
  return {
    id: text(raw.id),
    email: text(raw.email),
    firstName: text(raw.first_name),
    lastName: text(raw.last_name),
    role: text(raw.role, "customer"),
    isActive: raw.is_active !== false,
    ...(raw.created_at ? { createdAt: raw.created_at } : {}),
  };
}

function normalizeEvent(raw: Record<string, unknown>): AdminEvent {
  return {
    id: text(raw.id),
    type: text(raw.type, "page_view") as AdminEvent["type"],
    createdAt: text(raw.createdAt),
    ...(raw.productId ? { productId: text(raw.productId) } : {}),
    ...(raw.productSlug ? { productSlug: text(raw.productSlug) } : {}),
    ...(raw.sku ? { sku: text(raw.sku) } : {}),
    ...(raw.dropSlug ? { dropSlug: text(raw.dropSlug) } : {}),
    ...(raw.destination ? { destination: text(raw.destination) } : {}),
    ...(raw.query ? { query: text(raw.query) } : {}),
  };
}

function normalizeMetrics(raw: Record<string, any>): ServerMetrics {
  const kpis: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw.kpis ?? {})) {
    kpis[
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())
    ] = Number(value) || 0;
  }
  return {
    days: number(raw.days, 30),
    generatedAt: text(raw.generated_at),
    source: "server",
    assumptions: raw.assumptions ?? {},
    formulas: raw.formulas ?? {},
    kpis,
    trend: (raw.trend ?? []).map((point: Record<string, any>) => ({
      date: text(point.date),
      label: text(point.date).slice(5),
      revenueMinor: number(point.revenue_minor),
      orders: number(point.orders),
      units: number(point.units),
      moving_average_7d: number(point.moving_average_7d),
    })),
    months: (raw.months ?? []).map((row: Record<string, any>) => ({
      key: text(row.month),
      label: new Date(`${text(row.month)}-01T00:00:00Z`).toLocaleDateString(
        "en-GB",
        { month: "short", year: "numeric", timeZone: "UTC" },
      ),
      revenueMinor: number(row.revenue_minor),
      units: 0,
      count: number(row.orders),
    })),
    breakdowns: {
      products: (raw.breakdowns?.products ?? []).map(normalizeBreakdown),
      sizes: (raw.breakdowns?.sizes ?? []).map(normalizeBreakdown),
      colors: (raw.breakdowns?.colors ?? []).map(normalizeBreakdown),
    },
    low_stock: raw.low_stock ?? [],
    orders: (raw.orders ?? []).map(normalizeOrder),
  };
}

function normalizeBreakdown(row: Record<string, any>) {
  return {
    key: text(row.key),
    label: text(row.label),
    revenueMinor: number(row.revenue_minor),
    units: number(row.units),
    count: number(row.count),
  };
}

export const apiAdminService: AdminService = {
  async metrics(days): Promise<ServerMetrics> {
    const raw = await apiRequest<Record<string, any>>(
      `/api/v1/admin/metrics?days=${days}`,
    );
    return normalizeMetrics(raw);
  },
  async createProduct(input: NewProduct): Promise<void> {
    await apiRequest("/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        slug: input.slug,
        name: input.name,
        category: input.category,
        collection: input.collection,
        description: input.description ?? "",
        image_url: input.imageUrl ?? "",
        sizes: input.sizes,
        colors: input.colors,
        price_minor: input.priceMinor,
        stock_quantity: input.stockQuantity,
        status: "active",
        is_new: true,
      }),
    });
  },
  async archiveProduct(id): Promise<void> {
    await apiRequest(`/api/v1/admin/products/${id}`, { method: "DELETE" });
  },
  async uploadImage(filename, dataUrl): Promise<string> {
    const body = await apiRequest<{ url: string }>("/api/v1/admin/uploads", {
      method: "POST",
      body: JSON.stringify({
        filename,
        data: dataUrl.split(",")[1] ?? dataUrl,
      }),
    });
    return body.url;
  },
  async advise(signals, question = "", model): Promise<AiAdvice> {
    return apiRequest<AiAdvice>("/api/v1/admin/ai/advise", {
      method: "POST",
      body: JSON.stringify({
        question,
        signals,
        ...(model?.url
          ? { api_url: model.url, api_key: model.key, model: model.model }
          : {}),
      }),
    });
  },
  async orders(query: AdminOrderQuery = {}): Promise<AdminPage<AdminOrder>> {
    const page = normalizePage(
      await apiRequest<RawPage<RawOrder>>(
        `/api/v1/admin/orders?${orderQuery(query)}`,
      ),
      query.page ?? 1,
      query.pageSize ?? 25,
    );
    return { ...page, items: page.items.map(normalizeOrder) };
  },
  async order(id: string): Promise<AdminOrder> {
    return normalizeOrder(
      await apiRequest<RawOrder>(
        `/api/v1/admin/orders/${encodeURIComponent(id)}`,
      ),
    );
  },
  async setOrderStatus(id, status): Promise<AdminOrder> {
    return normalizeOrder(
      await apiRequest<RawOrder>(
        `/api/v1/admin/orders/${encodeURIComponent(id)}/status`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      ),
    );
  },
  async markPaymentCollected(id: string): Promise<AdminOrder> {
    return normalizeOrder(
      await apiRequest<RawOrder>(
        `/api/v1/admin/orders/${encodeURIComponent(id)}/payment/collected`,
        { method: "PATCH" },
      ),
    );
  },
  async load(): Promise<AdminData> {
    const [
      ordersPage,
      productsPage,
      customersPage,
      eventsResult,
      liveResult,
      performanceResult,
      seriesResult,
    ] = await Promise.all([
      apiRequest<RawPage<RawOrder>>("/api/v1/admin/orders?page_size=200"),
      apiRequest<RawPage<RawProduct>>("/api/v1/admin/products?page_size=200"),
      apiRequest<RawPage<RawCustomer>>("/api/v1/admin/customers?page_size=200"),
      apiRequest<{ events: Record<string, unknown>[] }>(
        "/api/v1/admin/analytics/events?days=30&limit=600",
      ).catch(() => ({ events: [] })),
      apiRequest<AdminData["live"]>("/api/v1/admin/analytics/live").catch(
        () => undefined,
      ),
      apiRequest<{ products: NonNullable<AdminData["productPerformance"]> }>(
        "/api/v1/admin/analytics/products?days=30",
      ).catch(() => ({ products: [] })),
      apiRequest<{ points: NonNullable<AdminData["eventSeries"]> }>(
        "/api/v1/admin/analytics/series?days=30",
      ).catch(() => ({ points: [] })),
    ]);
    const orders = normalizePage(ordersPage);
    const products = normalizePage(productsPage);
    const customers = normalizePage(customersPage);
    return {
      source: "api",
      generatedAt: new Date().toISOString(),
      orders: orders.items.map(normalizeOrder),
      products: products.items.map(normalizeProduct),
      customers: customers.items.map(normalizeCustomer),
      events: eventsResult.events.map(normalizeEvent),
      carts: [],
      wishlistCount: 0,
      newsletterCount: 0,
      contactCount: 0,
      live: liveResult,
      productPerformance: performanceResult.products,
      eventSeries: seriesResult.points,
      limitations: [
        orders.total > orders.items.length
          ? `Dashboard totals use the newest ${orders.items.length} of ${orders.total} orders and ${customers.items.length} of ${customers.total} customers. Use the order explorer to filter the full history.`
          : `All ${orders.total} orders and ${customers.total} customers are included.`,
      ],
    };
  },
};
