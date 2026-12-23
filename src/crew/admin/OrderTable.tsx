import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AdminOrder } from "../../domain/admin";
import { unitsIn } from "../../services/adminAnalytics";
import { dayTime, displayName, money, orderRef, plural } from "./format";
import { Empty, Payment, Status, Table, type Column } from "./kit";

/** A link that opens an order over the page you are on. */
export function OrderLink({ id }: { id: string }) {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set("order", id);
  return (
    <Link className="oc-ref" to={{ search: next.toString() }}>
      {orderRef(id)}
    </Link>
  );
}

export const piecesIn = (order: AdminOrder) => {
  const [first] = order.items;
  if (!first) return "No pieces";
  const rest = unitsIn(order) - first.quantity;
  return `${displayName(first.productName)}, ${first.color} ${first.size}${
    first.quantity > 1 ? ` × ${first.quantity}` : ""
  }${rest ? `, and ${rest} more` : ""}`;
};

export function OrderTable({
  orders,
  empty,
  action,
}: {
  orders: readonly AdminOrder[];
  empty?: ReactNode;
  /** An extra column, for pages that act on a row. */
  action?: Column<AdminOrder>;
}) {
  const [params] = useSearchParams();
  return (
    <Table
      label="Orders, newest first"
      rows={orders}
      rowKey={(order) => order.id}
      selected={params.get("order")}
      empty={
        empty ?? (
          <Empty title="No orders yet">
            They show here the moment someone checks out.
          </Empty>
        )
      }
      columns={[
        {
          head: "Order",
          phone: "title",
          cell: (order) => <OrderLink id={order.id} />,
        },
        {
          head: "Status",
          phone: "start",
          cell: (order) => <Status status={order.status} />,
        },
        {
          head: "Placed",
          phone: "end",
          cell: (order) => dayTime(order.createdAt),
        },
        {
          head: "Customer",
          phone: "line",
          cell: (order) => <span className="oc-clip">{order.email}</span>,
        },
        {
          head: "Pieces",
          wide: true,
          phone: "line",
          cell: (order) => (
            <span className="oc-clip" title={plural(unitsIn(order), "piece")}>
              {piecesIn(order)}
            </span>
          ),
        },
        {
          head: "Payment",
          phone: "hide",
          cell: (order) => <Payment status={order.paymentStatus} />,
        },
        {
          head: "Total",
          number: true,
          phone: "end",
          cell: (order) => money(order.totalMinor),
        },
        ...(action ? [action] : []),
      ]}
    />
  );
}
