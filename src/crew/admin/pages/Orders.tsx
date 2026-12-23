import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AdminOrder, AdminOrderQuery } from "../../../domain/admin";
import { unitsIn } from "../../../services/adminAnalytics";
import { useOrders } from "../data";
import { downloadCsv, plural } from "../format";
import { Block, Choice, Empty, Field, PageHead, Pager } from "../kit";
import { OrderTable, piecesIn } from "../OrderTable";
import { OPEN_STATUSES, paymentName, statusName, STEPS } from "../orders";
import { adminService } from "../service";
import { useConsoleStore } from "../store";

const PAGE_SIZE = 25;
const EXPORT_PAGE = 500;

const FILTERS: { value: string; name: string; statuses: readonly string[] }[] =
  [
    { value: "", name: "All", statuses: [] },
    { value: "open", name: "Open", statuses: OPEN_STATUSES },
    ...STEPS.map((step) => ({
      value: step.key,
      name: step.name,
      statuses: step.statuses,
    })),
    { value: "cancelled", name: "Cancelled", statuses: ["cancelled"] },
  ];

/** The API searches by email or by phone; digits mean a phone. */
export function readQuery(params: URLSearchParams): AdminOrderQuery {
  const typed = params.get("q")?.trim() ?? "";
  const phone = /^\+?[\d\s-]+$/.test(typed);
  const filter = FILTERS.find((item) => item.value === params.get("status"));
  return {
    page: Math.max(1, Number(params.get("page")) || 1),
    pageSize: PAGE_SIZE,
    status: filter?.statuses ?? [],
    ...(typed
      ? phone
        ? { phone: typed.replace(/[\s-]/g, "") }
        : { email: typed }
      : {}),
    ...(params.get("from") ? { from: params.get("from")! } : {}),
    ...(params.get("to") ? { to: params.get("to")! } : {}),
  };
}

const HEADERS = [
  "Order",
  "Placed",
  "Status",
  "Payment",
  "Email",
  "Phone",
  "Pieces",
  "Units",
  "Delivery (EGP)",
  "Total (EGP)",
  "Address",
  "Bosta number",
];
const csvRow = (order: AdminOrder) => [
  order.id,
  order.createdAt,
  statusName(order.status),
  paymentName(order.paymentStatus),
  order.email,
  order.phone ?? "",
  piecesIn(order),
  unitsIn(order),
  order.deliveryMinor / 100,
  order.totalMinor / 100,
  order.deliverTo ?? "",
  order.courierTracking ?? "",
];

export default function Orders() {
  const [params, setParams] = useSearchParams();
  const notify = useConsoleStore((state) => state.notify);
  const [exporting, setExporting] = useState(false);
  const typed = params.get("q") ?? "";
  const [draft, setDraft] = useState(typed);
  const query = readQuery(params);
  const orders = useOrders(query);

  // Back, forward and search results change the address; the box follows.
  useEffect(() => setDraft(typed), [typed]);

  const set = (changes: Record<string, string>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        // Any new filter starts again at the first page.
        if (!("page" in changes)) next.delete("page");
        for (const [key, value] of Object.entries(changes))
          if (value) next.set(key, value);
          else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const filtered = ["q", "status", "from", "to"].some((key) => params.get(key));
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  const exportAll = async () => {
    setExporting(true);
    try {
      const rows: AdminOrder[] = [];
      let total = 0;
      for (let page = 1; page <= 20; page += 1) {
        const next = await adminService.orders({
          ...query,
          page,
          pageSize: EXPORT_PAGE,
        });
        rows.push(...next.items);
        total = next.total;
        if (!next.items.length || rows.length >= total) break;
      }
      downloadCsv(`crew-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
        HEADERS,
        ...rows.map(csvRow),
      ]);
      notify(
        "done",
        rows.length < total
          ? `Saved the newest ${plural(rows.length, "order")} of ${total}.`
          : `Saved ${plural(rows.length, "order")}.`,
      );
    } catch (error) {
      notify(
        "failed",
        error instanceof Error ? error.message : "The export didn’t finish.",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHead
        title="Orders"
        note={
          orders.data
            ? `${plural(orders.data.total, "order")}${filtered ? " in this view" : ""}, newest first`
            : undefined
        }
      >
        <button
          type="button"
          className="oc-btn"
          disabled={exporting || !orders.data?.total}
          onClick={() => void exportAll()}
        >
          {exporting ? "Saving…" : "Export CSV"}
        </button>
      </PageHead>

      <Choice
        label="Order status"
        options={FILTERS}
        value={params.get("status") ?? ""}
        onChange={(status) => set({ status })}
      />
      <form
        className="oc-filters"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          set({ q: draft.trim() });
        }}
      >
        <Field label="Email or phone">
          <input
            type="search"
            value={draft}
            autoComplete="off"
            onChange={(event) => {
              setDraft(event.target.value);
              // The box's own clear button should clear the list too.
              if (!event.target.value) set({ q: "" });
            }}
          />
        </Field>
        <Field label="From">
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => set({ from: event.target.value })}
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => set({ to: event.target.value })}
          />
        </Field>
        <button type="submit" className="oc-btn">
          Search
        </button>
        {filtered && (
          <button
            type="button"
            className="oc-btn oc-btn--quiet"
            onClick={() => set({ q: "", status: "", from: "", to: "" })}
          >
            Clear filters
          </button>
        )}
      </form>

      <Block query={orders} rows={8}>
        {(page) => (
          <div aria-busy={orders.isFetching}>
            <OrderTable
              orders={page.items}
              empty={
                filtered ? (
                  <Empty title="No orders match">
                    Try part of the email or phone, or clear the filters.
                  </Empty>
                ) : undefined
              }
            />
            <Pager
              page={page.page}
              pageSize={PAGE_SIZE}
              total={page.total}
              busy={orders.isFetching}
              noun="order"
              onPage={(next) => set({ page: String(next) })}
            />
          </div>
        )}
      </Block>
    </>
  );
}
