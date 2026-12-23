import type {
  AdminAuditEntry,
  AdminCustomer,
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
  ProductAttention,
  ServerMetrics,
  SystemStatus,
} from "../domain/admin";
import type { AdminService, NewProduct, ProductChanges } from "./adminService";
import { windowStart } from "./adminAnalytics";
import { apiRequest } from "./apiClient";

/** Raw API rows. Every field is read defensively: see `text` and `number`. */
type Raw = Record<string, unknown>;
type RawPage = {
  items?: Raw[];
  total?: number;
  page?: number;
  page_size?: number;
};

const ADMIN = "/api/v1/admin";
/** The API's largest pages for the admin and the public product lists. */
const ADMIN_PAGE = 500;
const PUBLIC_PAGE = 48;
const MAX_ORDER_PAGES = 3;

const text = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : fallback;
const number = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const list = (value: unknown): Raw[] =>
  Array.isArray(value) ? (value as Raw[]) : [];

function toPage<T>(raw: RawPage, read: (row: Raw) => T): AdminPage<T> {
  const items = (raw.items ?? []).map(read);
  return {
    items,
    total: raw.total ?? items.length,
    page: raw.page ?? 1,
    pageSize: raw.page_size ?? items.length,
  };
}

export function orderParams(query: AdminOrderQuery = {}): string {
  const params = new URLSearchParams();
  params.set("page", String(query.page ?? 1));
  params.set("page_size", String(query.pageSize ?? 25));
  for (const status of [query.status ?? []].flat())
    if (status) params.append("status", status);
  if (query.email?.trim()) params.set("email", query.email.trim());
  if (query.phone?.trim()) params.set("phone", query.phone.trim());
  if (query.from) params.set("from_date", query.from);
  if (query.to) params.set("to_date", query.to);
  return params.toString();
}

/** Where the order goes, and the customer's map pin if they dropped one. */
function shipTo(value: unknown) {
  if (!value || typeof value !== "object") return {};
  const address = value as Raw;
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

function readOrder(raw: Raw): AdminOrder {
  return {
    id: text(raw.id),
    createdAt: text(raw.created_at, new Date(0).toISOString()),
    email: text(raw.email),
    currency: text(raw.currency, "EGP"),
    status: text(raw.status),
    paymentStatus: text(raw.payment_status),
    subtotalMinor: number(raw.subtotal_minor),
    deliveryMinor: number(raw.delivery_minor),
    totalMinor: number(raw.total_minor),
    phone: text(raw.phone),
    courierTracking: text(raw.courier_tracking),
    courierState: text(raw.courier_state),
    ...shipTo(raw.shipping_address),
    items: list(raw.items).map((item) => ({
      productName: text(item.product_name, "Piece"),
      sku: text(item.sku),
      size: text(item.size),
      color: text(item.color),
      quantity: number(item.quantity, 1),
      unitPriceMinor: number(item.unit_price_minor),
    })),
  };
}

const minor = (value: unknown) => Math.round(number(value) * 100);

/**
 * One product, from either list. The admin list gives variant prices in minor
 * units; the public one in pounds, with each variant's own sale price.
 */
export function readProduct(
  raw: Raw,
  onSale: boolean,
  featured: boolean,
): AdminProduct {
  const id = text(raw.id);
  const salePriceMinor =
    typeof raw.salePrice === "number" ? minor(raw.salePrice) : undefined;
  const colors = new Map(
    list(raw.colors).map((color) => [text(color.name), text(color.value)]),
  );
  const variants = list(raw.variants).map((variant, index) => ({
    id: text(variant.id, `variant-${index}`),
    productId: id,
    sku: text(variant.sku),
    productName: text(raw.name, "Piece"),
    category: text(raw.category),
    collection: text(raw.collection),
    size: text(variant.size),
    color: text(variant.color),
    colorValue: text(variant.colorValue) || colors.get(text(variant.color)),
    priceMinor:
      typeof variant.price_minor === "number"
        ? variant.price_minor
        : minor(variant.price ?? raw.price),
    ...(typeof variant.salePrice === "number"
      ? { salePriceMinor: minor(variant.salePrice) }
      : {}),
    stockQuantity: number(variant.stock_quantity ?? variant.stockQuantity),
  }));
  return {
    id,
    slug: text(raw.slug),
    name: text(raw.name, "Piece"),
    description: text(raw.description),
    category: text(raw.category),
    collection: text(raw.collection),
    currency: text(raw.currency, "EGP"),
    // `price` is already the lowest price, sale included; the variants keep
    // the full one.
    priceMinor: variants[0]?.priceMinor ?? minor(raw.price),
    ...(salePriceMinor ? { salePriceMinor } : {}),
    onSale,
    featured,
    isNew: raw.isNew === true,
    bestSeller: raw.bestSeller === true,
    imageUrl: text(raw.imageUrl),
    variants,
  };
}

/** Every piece the shop shows, straight from the API rather than a cache. */
async function shopList(featured = false): Promise<Raw[]> {
  const rows: Raw[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const body = await apiRequest<{ items?: Raw[]; total?: number }>(
      `/api/v1/products?page=${page}&page_size=${PUBLIC_PAGE}${featured ? "&featured=true" : ""}`,
      { cache: "no-store" },
    );
    rows.push(...(body.items ?? []));
    if (!body.items?.length || rows.length >= (body.total ?? 0)) break;
  }
  return rows;
}

function readMetrics(raw: Raw): ServerMetrics {
  const kpis: Record<string, number> = {};
  for (const [key, value] of Object.entries((raw.kpis as Raw) ?? {}))
    kpis[
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())
    ] = Number(value) || 0;
  return {
    days: number(raw.days, 30),
    generatedAt: text(raw.generated_at),
    assumptions: (raw.assumptions as ServerMetrics["assumptions"]) ?? {},
    formulas: (raw.formulas as ServerMetrics["formulas"]) ?? {},
    kpis,
    months: list(raw.months).map((row) => ({
      key: text(row.month),
      label: new Date(`${text(row.month)}-01T00:00:00Z`).toLocaleDateString(
        "en-GB",
        { month: "short", year: "numeric", timeZone: "UTC" },
      ),
      revenueMinor: number(row.revenue_minor),
      units: 0,
      count: number(row.orders),
    })),
  };
}

const readCustomer = (raw: Raw): AdminCustomer => ({
  id: text(raw.id),
  email: text(raw.email),
  firstName: text(raw.first_name),
  lastName: text(raw.last_name),
  role: text(raw.role, "customer"),
  isActive: raw.is_active !== false,
});

const readMessage = (raw: Raw): AdminMessage => ({
  id: text(raw.id),
  name: text(raw.name),
  email: text(raw.email),
  topic: text(raw.topic),
  message: text(raw.message),
  createdAt: text(raw.created_at),
});

const readSubscriber = (raw: Raw): AdminSubscriber => ({
  id: text(raw.id),
  email: text(raw.email),
  createdAt: text(raw.created_at),
});

const readAudit = (raw: Raw): AdminAuditEntry => ({
  id: text(raw.id),
  ...(raw.actor_user_id ? { actorId: text(raw.actor_user_id) } : {}),
  actorRole: text(raw.actor_role),
  action: text(raw.action),
  resource: text(raw.resource),
  resourceId: text(raw.resource_id),
  outcome: text(raw.outcome),
  metadata: (raw.metadata as Raw) ?? {},
  createdAt: text(raw.created_at),
});

const readGroup = (raw: Raw): AdminGroup => ({
  id: text(raw.id),
  name: text(raw.name),
  slug: text(raw.slug),
  ...(raw.description ? { description: text(raw.description) } : {}),
});

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const at = (id: string) => encodeURIComponent(id);

export const apiAdminService: AdminService = {
  source: "api",

  async orders(query = {}) {
    return toPage(
      await apiRequest<RawPage>(`${ADMIN}/orders?${orderParams(query)}`),
      readOrder,
    );
  },
  async order(id) {
    return readOrder(await apiRequest<Raw>(`${ADMIN}/orders/${at(id)}`));
  },
  async ordersSince(days) {
    const from = new Date(windowStart(days, new Date()))
      .toISOString()
      .slice(0, 10);
    const orders: AdminOrder[] = [];
    let total = 0;
    for (let page = 1; page <= MAX_ORDER_PAGES; page += 1) {
      const next = await this.orders({ page, pageSize: ADMIN_PAGE, from });
      orders.push(...next.items);
      total = next.total;
      if (!next.items.length || orders.length >= total) break;
    }
    return { orders, total };
  },
  async setOrderStatus(id, status) {
    return readOrder(
      await apiRequest<Raw>(
        `${ADMIN}/orders/${at(id)}/status`,
        send("PATCH", { status }),
      ),
    );
  },
  async markPaymentCollected(id) {
    return readOrder(
      await apiRequest<Raw>(
        `${ADMIN}/orders/${at(id)}/payment/collected`,
        send("PATCH"),
      ),
    );
  },

  async products(full) {
    const [all, shown, first] = await Promise.all([
      full
        ? apiRequest<RawPage>(`${ADMIN}/products?page_size=${ADMIN_PAGE}`)
        : null,
      shopList(),
      shopList(true),
    ]);
    const onSale = new Set(shown.map((row) => row.id));
    const featured = new Set(first.map((row) => row.id));
    return (all ? (all.items ?? []) : shown).map((row) =>
      readProduct(row, onSale.has(row.id), featured.has(row.id)),
    );
  },
  async createProduct(input: NewProduct) {
    await apiRequest(
      `${ADMIN}/products`,
      send("POST", {
        slug: input.slug,
        name: input.name,
        category: input.category,
        collection: input.collection,
        description: input.description,
        image_url: input.imageUrl,
        sizes: input.sizes,
        colors: input.colors,
        price_minor: input.priceMinor,
        stock_quantity: input.stockQuantity,
        featured: input.featured,
        is_new: true,
        status: input.publish ? "active" : "draft",
      }),
    );
  },
  async updateProduct(id, changes: ProductChanges) {
    const { imageUrl, priceMinor, isNew, bestSeller, ...same } = changes;
    await apiRequest(
      `${ADMIN}/products/${at(id)}`,
      // JSON.stringify drops the undefined ones, so only real changes go out.
      send("PATCH", {
        ...same,
        image_url: imageUrl,
        price_minor: priceMinor,
        is_new: isNew,
        best_seller: bestSeller,
      }),
    );
  },
  async archiveProduct(id) {
    await apiRequest(`${ADMIN}/products/${at(id)}`, send("DELETE"));
  },
  async uploadImage(filename, dataUrl) {
    const body = await apiRequest<{ url: string }>(
      `${ADMIN}/uploads`,
      send("POST", { filename, data: dataUrl.split(",")[1] ?? dataUrl }),
    );
    return body.url;
  },
  async adjustStock(variantId, delta, reason) {
    await apiRequest(
      `${ADMIN}/inventory/${at(variantId)}/adjust`,
      send("POST", { delta, reason }),
    );
  },
  async categories() {
    return (
      await apiRequest<Raw[]>("/api/v1/categories", { cache: "no-store" })
    ).map(readGroup);
  },
  async collections() {
    return (
      await apiRequest<Raw[]>("/api/v1/collections", { cache: "no-store" })
    ).map(readGroup);
  },
  async createCategory(input) {
    await apiRequest(`${ADMIN}/categories`, send("POST", input));
  },
  async createCollection(input) {
    await apiRequest(`${ADMIN}/collections`, send("POST", input));
  },

  async customers() {
    return toPage(
      await apiRequest<RawPage>(`${ADMIN}/customers?page_size=${ADMIN_PAGE}`),
      readCustomer,
    );
  },
  async setCustomerActive(id, active) {
    await apiRequest(
      `${ADMIN}/customers/${at(id)}/status?active=${active}`,
      send("PATCH"),
    );
  },
  async setCustomerRole(id, role) {
    await apiRequest(
      `${ADMIN}/customers/${at(id)}/role?role=${at(role)}`,
      send("PATCH"),
    );
  },
  async messages(page) {
    return toPage(
      await apiRequest<RawPage>(`${ADMIN}/messages?page=${page}&page_size=25`),
      readMessage,
    );
  },
  async subscribers(page) {
    return toPage(
      await apiRequest<RawPage>(
        `${ADMIN}/newsletter?page=${page}&page_size=50`,
      ),
      readSubscriber,
    );
  },

  live: () => apiRequest<AdminLive>(`${ADMIN}/analytics/live`),
  async attention(days) {
    const body = await apiRequest<{ products?: Raw[] }>(
      `${ADMIN}/analytics/products?days=${days}`,
    );
    return (body.products ?? []).map((row): ProductAttention => ({
      slug: text(row.slug),
      name: text(row.name),
      views: number(row.views),
      adds: number(row.adds),
      units: number(row.units),
      orderedMinor: number(row.revenueMinor),
    }));
  },
  async activity(days) {
    const body = await apiRequest<{ points?: Raw[] }>(
      `${ADMIN}/analytics/series?days=${days}`,
    );
    return (body.points ?? []).map((point) => ({
      date: text(point.date),
      views: number(point.views),
      adds: number(point.adds),
    }));
  },
  async events(days) {
    const body = await apiRequest<{ events?: Raw[] }>(
      `${ADMIN}/analytics/events?days=${days}&limit=2000`,
    );
    return (body.events ?? []).map((raw): AdminEvent => ({
      id: text(raw.id),
      type: text(raw.type, "page_view") as AdminEvent["type"],
      createdAt: text(raw.createdAt),
      ...(raw.productSlug ? { productSlug: text(raw.productSlug) } : {}),
      ...(raw.query ? { query: text(raw.query) } : {}),
    }));
  },
  async metrics(days) {
    return readMetrics(await apiRequest<Raw>(`${ADMIN}/metrics?days=${days}`));
  },
  advise: (signals, question = "", model) =>
    apiRequest<AiAdvice>(
      `${ADMIN}/ai/advise`,
      send("POST", {
        question,
        signals,
        ...(model?.url
          ? { api_url: model.url, api_key: model.key, model: model.model }
          : {}),
      }),
    ),

  async audit(page, pageSize) {
    return toPage(
      await apiRequest<RawPage>(
        `${ADMIN}/audit?page=${page}&page_size=${pageSize}`,
      ),
      readAudit,
    );
  },
  async system() {
    const raw = await apiRequest<Raw>("/api/admin/system/status");
    return {
      environment: text(raw.environment),
      services: (raw.services as SystemStatus["services"]) ?? {},
      warnings: (raw.warnings as SystemStatus["warnings"]) ?? [],
      checkedAt: text(raw.checked_at),
    };
  },
};
