import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminOrder, AdminOrderQuery } from "../../../domain/admin";
import { adminService } from "../../../app/services";
import type { OrderStatusChange } from "../../../services/adminService";
import { formatMoneyMinor } from "../../../utils/formatMoneyMinor";

const STATUSES: Array<{ value: string; label: string }> = [
  { value: "", label: "All states" },
  { value: "pending_payment", label: "Pending payment" },
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const PAGE_SIZE = 25;

const STATUS_LABELS: Record<OrderStatusChange, string> = {
  processing: "Mark processing",
  shipped: "Mark shipped",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
};

/** Order status transitions the backend permits (mirrors `allowed`). */
function nextStatuses(status: string): OrderStatusChange[] {
  switch (status) {
    case "pending_payment":
    case "confirmed":
      return ["processing", "cancelled"];
    case "processing":
      return ["shipped", "cancelled"];
    case "shipped":
      return ["delivered"];
    default:
      return [];
  }
}

type Filters = {
  status: string;
  email: string;
  phone: string;
  from: string;
  to: string;
};

const emptyFilters: Filters = {
  status: "",
  email: "",
  phone: "",
  from: "",
  to: "",
};

/** UUIDs shortened to their first block; readable ids (demo data) kept whole. */
const shortId = (id: string) =>
  id.length > 16 ? id.slice(0, 8).toUpperCase() : id;

function shortDate(iso: string) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
}

export function OrderExplorer({ currency }: { currency: string }) {
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [query, setQuery] = useState<AdminOrderQuery>({
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["admin", "orders", query],
    queryFn: () => adminService.orders(query),
    retry: false,
    placeholderData: (previous) => previous,
  });
  const detail = useQuery({
    queryKey: ["admin", "order", selectedId],
    queryFn: () => adminService.order(selectedId as string),
    enabled: Boolean(selectedId),
    retry: false,
  });

  const total = list.data?.total ?? 0;
  const page = query.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const money = (minor: number) => formatMoneyMinor(minor, currency);

  const apply = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery({
      page: 1,
      pageSize: PAGE_SIZE,
      ...(draft.status ? { status: draft.status } : {}),
      ...(draft.email.trim() ? { email: draft.email.trim() } : {}),
      ...(draft.phone.trim() ? { phone: draft.phone.trim() } : {}),
      ...(draft.from ? { from: draft.from } : {}),
      ...(draft.to ? { to: draft.to } : {}),
    });
  };

  const reset = () => {
    setDraft(emptyFilters);
    setQuery({ page: 1, pageSize: PAGE_SIZE });
  };

  const selected: AdminOrder | undefined = detail.data;
  const queryClient = useQueryClient();

  const orderAction = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: OrderStatusChange | "collect";
    }) =>
      action === "collect"
        ? adminService.markPaymentCollected(id)
        : adminService.setOrderStatus(id, action),
    onSuccess: (_order, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
      void queryClient.invalidateQueries({
        queryKey: ["admin", "order", variables.id],
      });
    },
  });

  return (
    <div className="admin-orders">
      <header className="admin-orders-heading">
        <div>
          <p className="store-eyebrow">ORDERS / FULL HISTORY</p>
          <h2>Find any order, then open it.</h2>
        </div>
        <span className="admin-orders-count">
          {list.isPending ? "LOADING…" : `${total} matching orders`}
        </span>
      </header>

      <form className="admin-order-filters" onSubmit={apply}>
        <label>
          STATE
          <select
            value={draft.status}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                status: event.target.value,
              }))
            }
          >
            {STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          CUSTOMER EMAIL
          <input
            type="search"
            value={draft.email}
            placeholder="buyer@example.com"
            onChange={(event) =>
              setDraft((current) => ({ ...current, email: event.target.value }))
            }
          />
        </label>
        <label>
          CUSTOMER PHONE
          <input
            type="tel"
            value={draft.phone}
            placeholder="+20 1..."
            onChange={(event) =>
              setDraft((current) => ({ ...current, phone: event.target.value }))
            }
          />
        </label>
        <label>
          FROM
          <input
            type="date"
            value={draft.from}
            onChange={(event) =>
              setDraft((current) => ({ ...current, from: event.target.value }))
            }
          />
        </label>
        <label>
          TO
          <input
            type="date"
            value={draft.to}
            onChange={(event) =>
              setDraft((current) => ({ ...current, to: event.target.value }))
            }
          />
        </label>
        <div className="admin-order-filter-actions">
          <button type="submit" className="primary-store-button">
            APPLY FILTERS
          </button>
          <button type="button" onClick={reset}>
            RESET
          </button>
        </div>
      </form>

      {list.isError ? (
        <p className="admin-product-message" role="alert">
          {list.error instanceof Error
            ? list.error.message
            : "Orders could not be loaded."}
        </p>
      ) : null}

      <div className="admin-table-scroll">
        <table>
          <thead>
            <tr>
              <th>ORDER</th>
              <th>DATE</th>
              <th>CUSTOMER</th>
              <th>STATE</th>
              <th className="align-right">ITEMS</th>
              <th className="align-right">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {(list.data?.items ?? []).map((order) => (
              <tr
                key={order.id}
                className="admin-order-row"
                aria-selected={selectedId === order.id}
                onClick={() =>
                  setSelectedId((current) =>
                    current === order.id ? null : order.id,
                  )
                }
              >
                <td className="mono">{shortId(order.id)}</td>
                <td>{shortDate(order.createdAt)}</td>
                <td>{order.email}</td>
                <td>
                  <span className={`admin-status status-${order.status}`}>
                    {order.status.replaceAll("_", " ")}
                  </span>
                </td>
                <td className="align-right">
                  {order.items.reduce((sum, item) => sum + item.quantity, 0)}
                </td>
                <td className="align-right">{money(order.totalMinor)}</td>
              </tr>
            ))}
            {!list.isPending && !list.data?.items.length && (
              <tr>
                <td colSpan={6}>No orders match these filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-order-pager">
        <button
          type="button"
          disabled={page <= 1 || list.isFetching}
          onClick={() =>
            setQuery((current) => ({ ...current, page: Math.max(1, page - 1) }))
          }
        >
          PREVIOUS
        </button>
        <span>
          PAGE {page} / {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages || list.isFetching}
          onClick={() =>
            setQuery((current) => ({ ...current, page: page + 1 }))
          }
        >
          NEXT
        </button>
      </div>

      {selectedId ? (
        <section className="admin-order-detail" aria-label="Order detail">
          {detail.isPending ? (
            <p>LOADING ORDER…</p>
          ) : detail.isError || !selected ? (
            <p role="alert">
              {detail.error instanceof Error
                ? detail.error.message
                : "This order could not be opened."}
            </p>
          ) : (
            <>
              <header>
                <div>
                  <p className="store-eyebrow">ORDER / {selected.id}</p>
                  <h3>{selected.email}</h3>
                  <p>
                    {shortDate(selected.createdAt)} ·{" "}
                    {selected.status.replaceAll("_", " ")} · payment{" "}
                    <span
                      className={`admin-status status-${selected.paymentStatus}`}
                    >
                      {selected.paymentStatus.replaceAll("_", " ")}
                    </span>
                  </p>
                  <p>
                    {selected.phone ? `Phone ${selected.phone} · ` : ""}
                    {selected.courierTracking
                      ? `Bosta ${selected.courierTracking}${
                          selected.courierState
                            ? ` (${selected.courierState})`
                            : ""
                        }`
                      : "Not with the courier yet"}
                  </p>
                  {selected.deliverTo && (
                    <p>
                      Deliver to {selected.deliverTo}
                      {selected.mapLink && (
                        <>
                          {" · "}
                          <a
                            href={selected.mapLink}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open the pin in Maps
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => setSelectedId(null)}>
                  CLOSE
                </button>
              </header>
              <div className="admin-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>ITEM</th>
                      <th>SKU</th>
                      <th>SIZE</th>
                      <th>COLOUR</th>
                      <th className="align-right">QTY</th>
                      <th className="align-right">UNIT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.items.map((item, index) => (
                      <tr key={`${item.sku}-${index}`}>
                        <td>{item.productName}</td>
                        <td>{item.sku}</td>
                        <td>{item.size}</td>
                        <td>{item.color}</td>
                        <td className="align-right">{item.quantity}</td>
                        <td className="align-right">
                          {money(item.unitPriceMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-order-actions" aria-label="Order actions">
                {nextStatuses(selected.status).map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={orderAction.isPending}
                    onClick={() =>
                      orderAction.mutate({ id: selected.id, action: status })
                    }
                  >
                    {STATUS_LABELS[status]}
                  </button>
                ))}
                {selected.paymentStatus === "pending" ? (
                  <button
                    type="button"
                    disabled={orderAction.isPending}
                    onClick={() =>
                      orderAction.mutate({ id: selected.id, action: "collect" })
                    }
                  >
                    Mark payment collected
                  </button>
                ) : null}
              </div>
              {orderAction.isError ? (
                <p className="admin-product-message" role="alert">
                  {orderAction.error instanceof Error
                    ? orderAction.error.message
                    : "The order action failed."}
                </p>
              ) : null}
              <dl className="admin-order-totals">
                <div>
                  <dt>SUBTOTAL</dt>
                  <dd>{money(selected.subtotalMinor)}</dd>
                </div>
                <div>
                  <dt>DELIVERY</dt>
                  <dd>{money(selected.deliveryMinor)}</dd>
                </div>
                <div>
                  <dt>TOTAL</dt>
                  <dd>{money(selected.totalMinor)}</dd>
                </div>
              </dl>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
