import { useCallback, useMemo } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { API_MODE } from "../../config/runtime";
import type {
  AdminOrderQuery,
  MetricRange,
  OrderWindow,
  SalesReport,
} from "../../domain/admin";
import { hasAdminPermission } from "../../lib/isAdmin";
import { computeSales, computeStock } from "../../services/adminAnalytics";
import { useAuthStore } from "../../state/authStore";
import { adminService } from "./service";
import { OPEN_STATUSES } from "./orders";
import { problemText } from "./format";
import { useConsoleStore } from "./store";

const MINUTE = 60_000;
const QUIET = { retry: false, refetchOnWindowFocus: false } as const;

/**
 * What this person's role may do, so the console asks only for what the API
 * will answer. The API still checks every request. The demo shows everything.
 */
export function useCan() {
  const role = useAuthStore((state) => state.user?.role);
  return useCallback(
    (permission: string) => !API_MODE || hasAdminPermission(role, permission),
    [role],
  );
}

/** Orders still moving. This is the day's work, so it refreshes itself. */
export function useOpenOrders() {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "orders", "open"],
    queryFn: () =>
      adminService.orders({ status: OPEN_STATUSES, pageSize: 500 }),
    enabled: can("orders.view"),
    refetchInterval: MINUTE,
    ...QUIET,
  });
}

export function useOrders(query: AdminOrderQuery) {
  return useQuery({
    queryKey: ["admin", "orders", "list", query],
    queryFn: () => adminService.orders(query),
    placeholderData: (previous) => previous,
    ...QUIET,
  });
}

export function useOrder(id: string | null) {
  return useQuery({
    queryKey: ["admin", "orders", "one", id],
    queryFn: () => adminService.order(id as string),
    enabled: Boolean(id),
    ...QUIET,
  });
}

/** The period's orders and the same number of days before, for comparison. */
export function useOrderWindow(range: MetricRange) {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "orders", "since", range],
    queryFn: () => adminService.ordersSince(range * 2),
    enabled: can("orders.view"),
    ...QUIET,
  });
}

export function useProducts() {
  const can = useCan();
  const full = can("products.view");
  return useQuery({
    queryKey: ["admin", "products", full],
    queryFn: () => adminService.products(full),
    enabled: full || can("inventory.view"),
    ...QUIET,
  });
}

/** Sales for the chosen period. Waits for orders; pieces only improve names. */
export function useSales(range: MetricRange): {
  query: UseQueryResult<OrderWindow>;
  sales: SalesReport | undefined;
  /** Set when the period holds more orders than the console loads. */
  partial?: string;
} {
  const query = useOrderWindow(range);
  const products = useProducts();
  const sales = useMemo(
    () =>
      query.data
        ? computeSales(query.data.orders, products.data ?? [], range)
        : undefined,
    [query.data, products.data, range],
  );
  const loaded = query.data?.orders.length ?? 0;
  const total = query.data?.total ?? 0;
  return {
    query,
    sales,
    ...(total > loaded
      ? {
          partial: `These figures use the newest ${loaded.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} orders.`,
        }
      : {}),
  };
}

export function useStock() {
  const query = useProducts();
  const stock = useMemo(
    () => (query.data ? computeStock(query.data) : undefined),
    [query.data],
  );
  return { query, stock };
}

/**
 * Whether the figures behind the to-do list, alerts and tips have arrived. An
 * empty list only means "nothing to do" once every one of them has.
 */
export function useUnread() {
  const range = useConsoleStore((state) => state.range);
  const sources = [
    useOpenOrders(),
    useOrderWindow(range),
    useMessages(),
    useProducts(),
  ];
  return {
    waiting: sources.some((source) => source.isLoading),
    missing: sources.some(
      (source) =>
        source.isLoadingError ||
        (source.isPending && source.fetchStatus === "paused"),
    ),
    stale: sources.some((source) => source.isRefetchError),
  };
}

export function useCustomers() {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "customers"],
    queryFn: () => adminService.customers(),
    enabled: can("customers.view"),
    ...QUIET,
  });
}

export function useMessages(page = 1) {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "messages", page],
    queryFn: () => adminService.messages(page),
    enabled: can("customers.view"),
    placeholderData: (previous) => previous,
    ...QUIET,
  });
}

export function useSubscribers(page = 1) {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "subscribers", page],
    queryFn: () => adminService.subscribers(page),
    enabled: can("customers.view"),
    placeholderData: (previous) => previous,
    ...QUIET,
  });
}

export function useAudit(page = 1, pageSize = 500) {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "audit", page, pageSize],
    queryFn: () => adminService.audit(page, pageSize),
    enabled: can("audit.view"),
    placeholderData: (previous) => previous,
    ...QUIET,
  });
}

export function useLive() {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "live"],
    queryFn: () => adminService.live(),
    enabled: can("analytics.view"),
    refetchInterval: MINUTE,
    ...QUIET,
  });
}

export function useAttention(range: MetricRange) {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "attention", range],
    queryFn: () => adminService.attention(range),
    enabled: can("analytics.view"),
    ...QUIET,
  });
}

export function useActivity(range: MetricRange) {
  return useQuery({
    queryKey: ["admin", "activity", range],
    queryFn: () => adminService.activity(range),
    ...QUIET,
  });
}

export function useEvents(range: MetricRange) {
  return useQuery({
    queryKey: ["admin", "events", range],
    queryFn: () => adminService.events(range),
    ...QUIET,
  });
}

export function useServerMetrics(range: MetricRange) {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "metrics", range],
    queryFn: () => adminService.metrics(range),
    enabled: can("analytics.view"),
    ...QUIET,
  });
}

export function useSystem() {
  const can = useCan();
  return useQuery({
    queryKey: ["admin", "system"],
    queryFn: () => adminService.system(),
    enabled: API_MODE && can("ops.view"),
    refetchInterval: MINUTE,
    ...QUIET,
  });
}

export function useGroups() {
  const categories = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => adminService.categories(),
    ...QUIET,
  });
  const collections = useQuery({
    queryKey: ["admin", "collections"],
    queryFn: () => adminService.collections(),
    ...QUIET,
  });
  return { categories, collections };
}

/**
 * A change to the store. It says what happened in a notice, then every figure
 * on screen is read again, since one change often moves several of them.
 */
export function useChange<Input>(
  run: (input: Input) => Promise<unknown>,
  done: (input: Input) => string,
) {
  const queryClient = useQueryClient();
  const notify = useConsoleStore((state) => state.notify);
  return useMutation<unknown, Error, Input>({
    mutationFn: run,
    onSuccess: (_result, input) => {
      notify("done", done(input));
      return queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (error) => notify("failed", problemText(error)),
  });
}
