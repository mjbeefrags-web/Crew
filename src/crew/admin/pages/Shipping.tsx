import type { AdminOrder, OrderWindow } from "../../../domain/admin";
import type { OrderStatusChange } from "../../../services/adminService";
import { useCan, useChange, useOpenOrders, useOrderWindow } from "../data";
import { dayTime, money, orderRef, plural } from "../format";
import { Block, Empty, PageHead, Panel, Table, Tag } from "../kit";
import { OrderLink, piecesIn } from "../OrderTable";
import {
  ACTION_NAME,
  cashToConfirm,
  courierState,
  missingCourier,
} from "../orders";
import { adminService } from "../service";
import { useConsoleStore } from "../store";

type Act = "cash" | OrderStatusChange;

/** One desk: the orders at a step, and the button that moves each one on. */
function Desk({
  title,
  note,
  orders,
  act,
  empty,
}: {
  title: string;
  note: string;
  orders: AdminOrder[];
  act: Act;
  empty: string;
}) {
  const can = useCan();
  const change = useChange(
    (order: AdminOrder) =>
      act === "cash"
        ? adminService.markPaymentCollected(order.id)
        : adminService.setOrderStatus(order.id, act),
    (order) =>
      act === "cash"
        ? `Cash for order ${orderRef(order.id)} is confirmed.`
        : `Order ${orderRef(order.id)} moved on.`,
  );
  const value = orders.reduce((sum, order) => sum + order.totalMinor, 0);
  return (
    <Panel
      title={`${title} (${orders.length})`}
      note={orders.length ? `${note} ${money(value)} in all.` : note}
    >
      <Table
        label={title}
        rows={orders}
        rowKey={(order) => order.id}
        empty={<p className="oc-quiet">{empty}</p>}
        columns={[
          {
            head: "Order",
            phone: "title",
            cell: (order) => <OrderLink id={order.id} />,
          },
          {
            head: "Going to",
            cell: (order) => (
              <span className="oc-stacked">
                <span className="oc-clip">
                  {order.deliverTo || "No address recorded"}
                </span>
                <small>
                  {order.phone ? (
                    <a href={`tel:${order.phone.replace(/\s/g, "")}`}>
                      {order.phone}
                    </a>
                  ) : (
                    "No phone given"
                  )}
                </small>
              </span>
            ),
          },
          {
            head: "Pieces",
            cell: (order) => <span className="oc-clip">{piecesIn(order)}</span>,
          },
          {
            head: "Bosta",
            cell: (order) =>
              order.courierTracking ? (
                <span className="oc-stacked">
                  {order.courierTracking}
                  <small>{courierState(order.courierState)}</small>
                </span>
              ) : missingCourier(order) ? (
                <Tag tone="bad">No number</Tag>
              ) : (
                "None"
              ),
          },
          {
            head: "Placed",
            wide: true,
            cell: (order) => dayTime(order.createdAt),
          },
          {
            head: "Cash",
            number: true,
            phone: "end",
            cell: (order) => money(order.totalMinor),
          },
          ...(can("orders.update")
            ? [
                {
                  head: "Next step",
                  cell: (order: AdminOrder) => (
                    <button
                      type="button"
                      className="oc-btn"
                      disabled={change.isPending}
                      aria-label={`${act === "cash" ? "Confirm cash" : ACTION_NAME[act]}, order ${orderRef(order.id)}`}
                      onClick={() => change.mutate(order)}
                    >
                      {act === "cash" ? "Confirm cash" : ACTION_NAME[act]}
                    </button>
                  ),
                },
              ]
            : []),
        ]}
      />
    </Panel>
  );
}

export default function Shipping() {
  const range = useConsoleStore((state) => state.range);
  const open = useOpenOrders();
  const recent = useOrderWindow(range);
  return (
    <>
      <PageHead
        title="Shipping"
        note="Every open order, by the desk it’s waiting at. Oldest first."
      />
      <Block query={open} rows={8}>
        {(page) => {
          const oldest = [...page.items].reverse();
          const at = (...statuses: string[]) =>
            oldest.filter((order) => statuses.includes(order.status));
          const untracked = oldest.filter(missingCourier);
          if (!oldest.length && !recent.data?.orders.some(cashToConfirm))
            return (
              <Empty title="Nothing to ship">
                New orders land here as soon as they’re placed.
              </Empty>
            );
          return (
            <>
              {untracked.length > 0 && (
                <p className="oc-notice" role="note">
                  <strong>
                    {plural(untracked.length, "order")} with no Bosta number.
                  </strong>{" "}
                  The shop books Bosta by itself at checkout. When that fails
                  there is no button to book again: create the delivery in
                  Bosta’s own dashboard.
                </p>
              )}
              <Desk
                title="To pack"
                note="Just placed."
                act="processing"
                orders={at("pending_payment", "confirmed")}
                empty="No new orders waiting."
              />
              <Desk
                title="To hand over"
                note="Packed and waiting for the courier."
                act="shipped"
                orders={at("processing")}
                empty="Nothing packed and waiting."
              />
              <Desk
                title="On its way"
                note="With Bosta, who updates these when they’re delivered."
                act="delivered"
                orders={at("shipped")}
                empty="Nothing on the road."
              />
            </>
          );
        }}
      </Block>
      <Block query={recent} rows={3}>
        {(window: OrderWindow) => (
          <Desk
            title="Cash to confirm"
            note={`Delivered, cash not confirmed. From orders placed in the last ${range * 2} days.`}
            act="cash"
            orders={window.orders.filter(cashToConfirm).reverse()}
            empty="All delivered cash is confirmed."
          />
        )}
      </Block>
    </>
  );
}
