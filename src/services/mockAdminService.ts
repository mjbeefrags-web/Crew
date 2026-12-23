/**
 * The demo console. Sample orders, visits and messages are generated the same
 * way on every load, and the console labels them as samples. Anything placed
 * or typed in this browser's demo shop is added to them. Changes made in the
 * console last until the page is reloaded, so every control can be tried.
 */
import type {
  AdminAuditEntry,
  AdminCustomer,
  AdminGroup,
  AdminMessage,
  AdminOrder,
  AdminPage,
  AdminProduct,
  AiAdvice,
  DayActivity,
  ProductAttention,
} from "../domain/admin";
import type { AdminService, OrderStatusChange } from "./adminService";
import { featuredProducts } from "../data/mock/catalog";
import { mockCommerceService } from "./mockCommerceService";
import { readInsightEvents } from "../lib/insights";
import { useAuthStore } from "../state/authStore";
import {
  computeSales,
  computeStock,
  unitsIn,
  windowStart,
} from "./adminAnalytics";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const HISTORY_DAYS = 180;

const PEOPLE = [
  ["Ada", "Mensah", "customer"],
  ["Noor", "Haddad", "customer"],
  ["Milo", "Vance", "customer"],
  ["Safia", "Rahman", "customer"],
  ["Ren", "Okafor", "customer"],
  ["Jules", "Marsh", "customer"],
  ["Kai", "Bello", "customer"],
  ["Amara", "Diallo", "customer"],
  ["Sample", "Owner", "owner"],
  ["Sample", "Support", "support"],
] as const;
const emailOf = (index: number) =>
  `${PEOPLE[index][0]}.${PEOPLE[index][1]}@example.com`.toLowerCase();
/** One sample buyer checks out without an account. */
const GUEST = "guest.buyer@example.com";
const AREAS = ["Maadi, Cairo", "Dokki, Giza", "Smouha, Alexandria"];

const random = (seed: number) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
};
const pick = <T>(items: readonly T[], seed: number): T =>
  items[Math.min(items.length - 1, Math.floor(random(seed) * items.length))];

function readStored<T>(key: string): T[] {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(key) ?? "[]",
    );
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function sampleProducts(): AdminProduct[] {
  return featuredProducts.map((product, index) => ({
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    category: product.category,
    collection: product.collection,
    currency: product.currency,
    priceMinor: Math.round(product.price * 100),
    onSale: true,
    featured: index < 2,
    isNew: product.isNew,
    bestSeller: product.bestSeller,
    imageUrl: product.imageUrl,
    variants: (product.variants ?? []).map((variant, variantIndex) => ({
      id: variant.id,
      productId: product.id,
      sku: variant.sku,
      productName: product.name,
      category: product.category,
      collection: product.collection,
      size: variant.size,
      color: variant.color,
      colorValue: variant.colorValue,
      priceMinor: Math.round(variant.price * 100),
      // A spread of full, low and empty sizes, so the stock grid has a job.
      stockQuantity: [18, 9, 4, 21, 12, 2, 14, 26, 7, 0, 16][
        (index * 3 + variantIndex) % 11
      ],
    })),
  }));
}

function sampleOrders(now: Date, products: AdminProduct[]): AdminOrder[] {
  const orders: AdminOrder[] = [];
  for (let day = 0; day < HISTORY_DAYS; day += 1) {
    // Two a day at most, a little busier recently than half a year ago.
    const count = Math.floor(random(day + 11) * (day < 90 ? 3 : 2.4));
    for (let index = 0; index < count; index += 1) {
      const seed = day * 17 + index * 41;
      const at = new Date(
        now.getTime() - day * DAY_MS - (1 + random(seed + 17) * 20) * HOUR_MS,
      );
      const age = (now.getTime() - at.getTime()) / DAY_MS;
      const cancelled = random(seed + 9) > 0.94;
      const status = cancelled
        ? "cancelled"
        : age < 1
          ? "confirmed"
          : age < 2.2
            ? "processing"
            : age < 4.5
              ? "shipped"
              : "delivered";
      const items = Array.from(
        { length: random(seed + 7) > 0.8 ? 2 : 1 },
        (_, line) => {
          // Squaring the draw makes some pieces sell better than others.
          const product =
            products[
              Math.floor(random(seed + 3 + line) ** 2 * products.length)
            ];
          const variant = pick(product.variants, seed + 5 + line);
          return {
            productId: product.id,
            productName: product.name,
            sku: variant.sku,
            size: variant.size,
            color: variant.color,
            quantity: 1,
            unitPriceMinor: variant.priceMinor,
          };
        },
      );
      const totalMinor = items.reduce((sum, i) => sum + i.unitPriceMinor, 0);
      const shipped = status === "shipped" || status === "delivered";
      orders.push({
        id: `SAMPLE-${day}-${index}`,
        createdAt: at.toISOString(),
        email:
          random(seed + 25) > 0.9
            ? GUEST
            : emailOf(Math.floor(random(seed + 23) * 8)),
        currency: "EGP",
        status,
        paymentStatus: cancelled
          ? "no_charge"
          : status === "delivered" && (age > 9 || random(seed + 13) > 0.4)
            ? "collected"
            : "pending",
        subtotalMinor: totalMinor,
        deliveryMinor: 0,
        totalMinor,
        phone: `+20 100 000 0${String(100 + (seed % 900)).slice(-3)}`,
        deliverTo: `${1 + (seed % 90)} Sample Street, ${pick(AREAS, seed + 29)}`,
        courierTracking:
          shipped && random(seed + 31) > 0.12
            ? `SAMPLE${String(day * 10 + index).padStart(5, "0")}`
            : "",
        courierState: shipped ? (status === "delivered" ? "45" : "41") : "",
        items,
      });
    }
  }
  return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The steps recent sample orders have been through, for their timelines. */
function sampleAudit(orders: AdminOrder[]): AdminAuditEntry[] {
  const steps = ["confirmed", "processing", "shipped", "delivered"];
  return orders
    .filter((order) => order.status !== "cancelled")
    .slice(0, 30)
    .flatMap((order) =>
      steps.slice(1, steps.indexOf(order.status) + 1).map((status, index) => ({
        id: `${order.id}-${status}`,
        actorRole: "owner",
        action: "order.status",
        resource: "order",
        resourceId: order.id,
        outcome: "success",
        metadata: { status_before: steps[index], status_after: status },
        createdAt: new Date(
          Date.parse(order.createdAt) + (index + 1) * 22 * HOUR_MS,
        ).toISOString(),
      })),
    )
    .filter((entry) => Date.parse(entry.createdAt) < Date.now())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const sampleMessages = (now: Date): AdminMessage[] =>
  [
    [3, "Where is my order", "Sample message: the parcel hasn’t arrived yet."],
    [27, "Sizing", "Sample message: is the hoodie roomy in the shoulders?"],
    [70, "Wholesale", "Sample message: do you sell to other shops?"],
  ].map(([hours, topic, message], index) => ({
    id: `sample-message-${index}`,
    name: `${PEOPLE[index][0]} ${PEOPLE[index][1]}`,
    email: emailOf(index),
    topic: String(topic),
    message: String(message),
    createdAt: new Date(now.getTime() - Number(hours) * HOUR_MS).toISOString(),
  }));

type Demo = {
  products: AdminProduct[];
  orders: AdminOrder[];
  /** Status and payment changes to orders placed in this browser's shop. */
  changes: Map<string, Partial<AdminOrder>>;
  customers: AdminCustomer[];
  audit: AdminAuditEntry[];
  messages: AdminMessage[];
  categories: AdminGroup[];
  collections: AdminGroup[];
};
let demo: Demo | null = null;

function state(): Demo {
  if (demo) return demo;
  const now = new Date();
  const products = sampleProducts();
  const orders = sampleOrders(now, products);
  demo = {
    products,
    orders,
    changes: new Map(),
    customers: PEOPLE.map(([firstName, lastName, role], index) => ({
      id: `demo-customer-${index}`,
      email: emailOf(index),
      firstName,
      lastName,
      role,
      isActive: true,
    })),
    audit: sampleAudit(orders),
    messages: sampleMessages(now),
    categories: [{ id: "hoodies", name: "Hoodies", slug: "hoodies" }],
    collections: [...new Set(products.map((p) => p.collection))].map(
      (name, index) => ({
        id: `collection-${index}`,
        name,
        slug: "psychedelic-minds",
      }),
    ),
  };
  return demo;
}

/** For tests: forget every change made in the demo. */
export const resetDemo = () => {
  demo = null;
};

function record(
  action: string,
  resource: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
) {
  state().audit.unshift({
    id: `demo-${Date.now()}-${state().audit.length}`,
    actorId: useAuthStore.getState().user?.id,
    actorRole: "owner",
    action,
    resource,
    resourceId,
    outcome: "success",
    metadata,
    createdAt: new Date().toISOString(),
  });
}

/** Orders placed in this browser's demo shop, in the console's shape. */
async function placedHere(products: AdminProduct[]): Promise<AdminOrder[]> {
  const records = await mockCommerceService.listDemoOrders();
  const index = new Map(products.map((product) => [product.id, product]));
  return records.map((order) => ({
    id: order.id,
    createdAt: order.createdAt,
    email: order.email,
    currency: order.currency,
    status: "confirmed",
    paymentStatus: "pending",
    subtotalMinor: Math.round(order.subtotal * 100),
    deliveryMinor: Math.round(order.delivery * 100),
    totalMinor: Math.round(order.total * 100),
    phone: order.phone,
    deliverTo: order.address?.join(", "),
    items: order.lines.map((line) => {
      const product = index.get(line.productId);
      const variant = product?.variants.find(
        (v) => v.size === line.size && v.color === line.color,
      );
      return {
        productId: line.productId,
        productName: product?.name ?? "Piece",
        sku: variant?.sku ?? "",
        size: line.size,
        color: line.color,
        quantity: line.quantity,
        unitPriceMinor: variant?.priceMinor ?? product?.priceMinor ?? 0,
      };
    }),
    ...state().changes.get(order.id),
  }));
}

async function allOrders(): Promise<AdminOrder[]> {
  const { products, orders } = state();
  return [...(await placedHere(products)), ...orders].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

function paged<T>(items: T[], page: number, pageSize: number): AdminPage<T> {
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

const NEXT: Record<string, OrderStatusChange[]> = {
  pending_payment: ["processing", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
};

function changeOrder(id: string, change: Partial<AdminOrder>) {
  const sample = state().orders.find((order) => order.id === id);
  if (sample) Object.assign(sample, change);
  else state().changes.set(id, { ...state().changes.get(id), ...change });
}

const variantById = (id: string) =>
  state()
    .products.flatMap((product) => product.variants)
    .find((variant) => variant.id === id);

const productById = (id: string) => {
  const product = state().products.find((item) => item.id === id);
  if (!product) throw new Error("Product not found.");
  return product;
};

/** Sample visits per piece per day, plus the ones made in this browser. */
function visits(days: number) {
  const start = windowStart(days, new Date());
  const here = readInsightEvents().filter(
    (event) => Date.parse(event.createdAt) >= start,
  );
  const perDay: DayActivity[] = Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * DAY_MS).toISOString().slice(0, 10);
    const day = Math.floor((start + index * DAY_MS) / DAY_MS);
    const mine = here.filter((event) => event.createdAt.startsWith(date));
    return {
      date,
      views:
        18 +
        Math.floor(random(day) * 26) +
        mine.filter((e) => ["page_view", "product_view"].includes(e.type))
          .length,
      adds:
        1 +
        Math.floor(random(day + 7) * 6) +
        mine.filter((e) => e.type === "add_to_bag").length,
    };
  });
  return { here, perDay };
}

export const mockAdminService: AdminService = {
  source: "demo",

  async orders(query = {}) {
    const statuses = [query.status ?? []].flat().filter(Boolean);
    const email = query.email?.trim().toLowerCase() ?? "";
    const phone = query.phone?.trim() ?? "";
    const found = (await allOrders()).filter((order) => {
      const day = order.createdAt.slice(0, 10);
      return (
        (!statuses.length || statuses.includes(order.status)) &&
        (!email || order.email.toLowerCase().includes(email)) &&
        (!phone || (order.phone ?? "").includes(phone)) &&
        (!query.from || day >= query.from) &&
        (!query.to || day <= query.to)
      );
    });
    return paged(found, query.page ?? 1, query.pageSize ?? 25);
  },
  async order(id) {
    const found = (await allOrders()).find((order) => order.id === id);
    if (!found) throw new Error("Order not found.");
    return found;
  },
  async ordersSince(days) {
    const start = windowStart(days, new Date());
    const orders = (await allOrders()).filter(
      (order) => Date.parse(order.createdAt) >= start,
    );
    return { orders, total: orders.length };
  },
  async setOrderStatus(id, status) {
    const order = await this.order(id);
    if (!NEXT[order.status]?.includes(status))
      throw new Error("This order status transition is not allowed.");
    changeOrder(id, {
      status,
      ...(status === "cancelled"
        ? {
            paymentStatus:
              order.paymentStatus === "pending" ? "no_charge" : "refunded_mock",
          }
        : {}),
    });
    if (status === "cancelled")
      for (const item of order.items) {
        const variant = state()
          .products.flatMap((product) => product.variants)
          .find((v) => v.sku === item.sku);
        if (variant) variant.stockQuantity += item.quantity;
      }
    record("order.status", "order", id, {
      status_before: order.status,
      status_after: status,
    });
    return this.order(id);
  },
  async markPaymentCollected(id) {
    changeOrder(id, { paymentStatus: "collected" });
    const order = await this.order(id);
    record("payment.collected", "payment", `cash-${id}`, {
      order_id: id,
      amount_minor: order.totalMinor,
    });
    return order;
  },

  async products(full) {
    // Copies, so the console sees a change only once it asks again.
    return structuredClone(
      state().products.filter((product) => full || product.onSale),
    );
  },
  async createProduct(input) {
    if (state().products.some((product) => product.slug === input.slug))
      throw new Error("A product with this slug or SKU already exists.");
    state().products.push({
      id: input.slug,
      slug: input.slug,
      name: input.name,
      description: input.description,
      category: input.category,
      collection: input.collection,
      currency: "EGP",
      priceMinor: input.priceMinor,
      onSale: input.publish,
      featured: input.featured,
      isNew: true,
      bestSeller: false,
      imageUrl: input.imageUrl,
      variants: input.colors.flatMap((color) =>
        input.sizes.map((size) => {
          const sku = `${input.slug}-${color.name}-${size}`
            .toLowerCase()
            .replaceAll(" ", "-");
          return {
            id: sku,
            productId: input.slug,
            sku,
            productName: input.name,
            category: input.category,
            collection: input.collection,
            size,
            color: color.name,
            colorValue: color.value,
            priceMinor: input.priceMinor,
            stockQuantity: input.stockQuantity,
          };
        }),
      ),
    });
    record("product.create", "product", input.slug, {
      slug: input.slug,
      status: input.publish ? "active" : "draft",
    });
  },
  async updateProduct(id, { status, priceMinor, ...changes }) {
    const product = productById(id);
    Object.assign(
      product,
      Object.fromEntries(
        Object.entries(changes).filter(([, value]) => value !== undefined),
      ),
    );
    if (status) product.onSale = status === "active";
    if (priceMinor !== undefined) {
      product.priceMinor = priceMinor;
      for (const variant of product.variants) variant.priceMinor = priceMinor;
    }
    record("product.update", "product", id, {
      fields: Object.keys(changes),
      price_changed: priceMinor !== undefined,
    });
  },
  async archiveProduct(id) {
    productById(id).onSale = false;
    record("product.archive", "product", id);
  },
  async uploadImage(_filename, dataUrl) {
    return dataUrl;
  },
  async adjustStock(variantId, delta, reason) {
    const variant = variantById(variantId);
    if (!variant) throw new Error("Variant not found.");
    if (variant.stockQuantity + delta < 0)
      throw new Error("Stock cannot be adjusted below zero.");
    variant.stockQuantity += delta;
    record("inventory.adjust", "variant", variantId, {
      delta,
      reason,
      stock_after: variant.stockQuantity,
    });
  },
  async categories() {
    return [...state().categories];
  },
  async collections() {
    return [...state().collections];
  },
  async createCategory(input) {
    state().categories.push({ id: input.slug, ...input });
    record("category.create", "category", input.slug, { slug: input.slug });
  },
  async createCollection(input) {
    state().collections.push({ id: input.slug, ...input });
    record("collection.create", "collection", input.slug, {
      slug: input.slug,
    });
  },

  async customers() {
    return paged(
      state().customers.map((customer) => ({ ...customer })),
      1,
      500,
    );
  },
  async setCustomerActive(id, active) {
    const customer = state().customers.find((item) => item.id === id);
    if (!customer) throw new Error("Customer not found.");
    record("customer.account_status", "user", id, {
      is_active_before: customer.isActive,
      is_active_after: active,
    });
    customer.isActive = active;
  },
  async setCustomerRole(id, role) {
    const customer = state().customers.find((item) => item.id === id);
    if (!customer) throw new Error("Customer not found.");
    record("role.assign", "user", id, {
      role_before: customer.role,
      role_after: role,
    });
    customer.role = role;
  },
  async messages(page) {
    const typed = readStored<Partial<AdminMessage>>("crewww-demo-contact").map(
      (message, index) => ({
        id: `demo-message-${index}`,
        name: message.name ?? "",
        email: message.email ?? "",
        topic: message.topic ?? "",
        message: message.message ?? "",
        createdAt: message.createdAt ?? new Date().toISOString(),
      }),
    );
    return paged([...typed, ...state().messages], page, 25);
  },
  async subscribers(page) {
    return paged(
      readStored<string>("crewww-demo-newsletter").map((email) => ({
        id: email,
        email,
        createdAt: "",
      })),
      page,
      50,
    );
  },

  async live() {
    const recent = readInsightEvents().filter(
      (event) => Date.now() - Date.parse(event.createdAt) < HOUR_MS,
    );
    const lastFive = recent.filter(
      (event) => Date.now() - Date.parse(event.createdAt) < HOUR_MS / 12,
    ).length;
    return {
      generatedAt: new Date().toISOString(),
      activeUsers: lastFive ? 1 : 0,
      eventsLast5m: lastFive,
      eventsLast1h: recent.length,
      topProductsNow: [],
    };
  },
  async attention(days): Promise<ProductAttention[]> {
    const { here } = visits(days);
    const { orders } = await this.ordersSince(days);
    return state().products.map((product, index) => {
      const lines = orders
        .flatMap((order) => order.items)
        .filter((item) => item.productId === product.id);
      const count = (type: string) =>
        here.filter((e) => e.type === type && e.productSlug === product.slug)
          .length;
      return {
        slug: product.slug,
        name: product.name,
        views: Math.round(days * (6.5 - index)) + count("product_view"),
        adds: Math.round(days * (0.9 - index * 0.12)) + count("add_to_bag"),
        units: lines.reduce((sum, line) => sum + line.quantity, 0),
        orderedMinor: lines.reduce(
          (sum, line) => sum + line.unitPriceMinor * line.quantity,
          0,
        ),
      };
    });
  },
  async activity(days) {
    return visits(days).perDay;
  },
  async events(days) {
    const start = windowStart(days, new Date());
    return readInsightEvents().filter(
      (event) => Date.parse(event.createdAt) >= start,
    );
  },
  async metrics(days) {
    const { orders } = await this.ordersSince(days * 2);
    const range = days === 7 ? 7 : days === 90 ? 90 : 30;
    const sales = computeSales(orders, state().products, range);
    const stock = computeStock(state().products);
    const { now, previous } = sales;
    const carts = days * 3;
    const months = new Map<string, { revenueMinor: number; count: number }>();
    for (const order of orders) {
      if (order.paymentStatus !== "collected") continue;
      const key = order.createdAt.slice(0, 7);
      const month = months.get(key) ?? { revenueMinor: 0, count: 0 };
      month.revenueMinor += order.totalMinor;
      month.count += 1;
      months.set(key, month);
    }
    return {
      days,
      generatedAt: new Date().toISOString(),
      assumptions: { sample_data: true, cogs_ratio: 0.45, cogs_is_proxy: true },
      formulas: {
        net_revenue_minor: "Sum of paid, non-cancelled order totals.",
        aov_minor: "net_revenue_minor / paid_orders",
        repeat_rate:
          "customers with 2+ paid orders / customers with 1+ paid order",
        sell_through: "units_sold / (units_sold + ending_stock_units)",
        days_of_cover: "ending_stock_units / (units_sold / days)",
      },
      kpis: {
        netRevenueMinor: now.revenueMinor,
        previousRevenueMinor: previous.revenueMinor,
        paidOrders: now.paidOrders,
        unitsSold: now.units,
        aovMinor: now.aovMinor,
        repeatRate: now.customers ? now.repeatCustomers / now.customers : 0,
        clvMinor: now.customers
          ? Math.round(now.revenueMinor / now.customers)
          : 0,
        sellThrough: now.units / (now.units + stock.units || 1),
        daysOfCover: now.units ? stock.units / (now.units / days) : 0,
        grossMarginProxy: 0.55,
        inventoryTurnoverProxy:
          (now.revenueMinor * 0.45) / (stock.valueMinor || 1),
        conversionProxy: now.paidOrders / (carts + now.paidOrders),
        activeCarts: carts,
        wishlistCount: readStored("arcfield-wishlist").length,
        newsletterCount: readStored("crewww-demo-newsletter").length,
        contactCount: state().messages.length,
      },
      months: [...months.entries()].sort().map(([key, month]) => ({
        key,
        label: new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }),
        units: 0,
        ...month,
      })),
    };
  },
  async advise(_signals, question = ""): Promise<AiAdvice> {
    const { items: orders } = await this.orders({
      status: ["confirmed", "processing"],
      pageSize: 500,
    });
    const stock = computeStock(state().products);
    const waiting = orders.reduce((sum, order) => sum + unitsIn(order), 0);
    return {
      provider: "demo",
      summary: question
        ? "The demo can’t answer questions. With the live API, the advisor reads this same snapshot and answers here."
        : "A sample of the advisor’s format, worked out from the demo’s own orders and stock.",
      recommendations: [
        {
          title: "Pack what is waiting",
          detail: `${orders.length} orders with ${waiting} pieces are not with the courier yet.`,
          priority: "high",
          horizon: "Today",
          evidence: "Demo orders",
        },
        {
          title: "Refill the empty sizes",
          detail: `${stock.out.length} sizes are sold out and ${stock.low.length} are close.`,
          priority: "medium",
          horizon: "This week",
          evidence: "Demo stock",
        },
      ],
      sources: [],
    };
  },

  async audit(page, pageSize) {
    return paged(state().audit, page, pageSize);
  },
  async system() {
    throw new Error("Service checks need the live API.");
  },
};
