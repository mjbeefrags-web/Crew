import { Link } from "react-router-dom";
import type { AdminOrder } from "../../domain/admin";
import type { OrderStatusChange } from "../../services/adminService";
import { API_MODE } from "../../config/runtime";
import {
  useAudit,
  useCan,
  useChange,
  useCustomers,
  useOrder,
  useProducts,
} from "./data";
import { dayTime, displayName, money, orderRef } from "./format";
import {
  Block,
  Confirm,
  Drawer,
  Moon,
  Payment,
  PiecePhoto,
  Status,
} from "./kit";
import {
  ACTION_NAME,
  courierState,
  nextStatuses,
  orderTimeline,
} from "./orders";
import { fullName, roleName } from "./people";
import { adminService } from "./service";

/** What each forward step tells the customer. Every one sends an email. */
const DONE: Record<OrderStatusChange, string> = {
  processing: "is being packed",
  shipped: "is marked as sent",
  delivered: "is marked as delivered",
  cancelled: "is cancelled, and its pieces are back in stock",
};

function Timeline({ order }: { order: AdminOrder }) {
  const can = useCan();
  const audit = useAudit();
  const customers = useCustomers();
  const who = (by?: string) => {
    if (!by) return "";
    const person = customers.data?.items.find((item) => item.id === by);
    return person
      ? fullName(person) || person.email
      : by.length > 30
        ? "a crew member"
        : roleName(by);
  };
  const steps = orderTimeline(order, audit.data?.items ?? []);
  return (
    <section className="oc-block" aria-label="Timeline">
      <h3>Timeline</h3>
      <ol className="oc-timeline">
        {steps.map((step) => (
          <li key={step.key}>
            <Moon status={step.status ?? "delivered"} />
            <div>
              <strong>{step.name}</strong>
              <small>
                {step.at ? dayTime(step.at) : "Time not recorded"}
                {step.by && ` by ${who(step.by)}`}
              </small>
            </div>
          </li>
        ))}
      </ol>
      {!can("audit.view") && (
        <p className="oc-quiet">
          Times for each step are in the activity log, which your role doesn’t
          include.
        </p>
      )}
    </section>
  );
}

function Actions({ order }: { order: AdminOrder }) {
  const can = useCan();
  const move = useChange(
    (status: OrderStatusChange) =>
      adminService.setOrderStatus(order.id, status),
    (status) => `Order ${orderRef(order.id)} ${DONE[status]}.`,
  );
  const collect = useChange<void>(
    () => adminService.markPaymentCollected(order.id),
    () => `Cash for order ${orderRef(order.id)} is confirmed.`,
  );
  const busy = move.isPending || collect.isPending;
  if (!can("orders.update"))
    return (
      <p className="oc-quiet">Your role can read orders but not change them.</p>
    );
  const next = nextStatuses(order.status);
  const forward = next.find((status) => status !== "cancelled");
  const pending =
    order.paymentStatus === "pending" && order.status !== "cancelled";
  if (!next.length && !pending)
    return <p className="oc-quiet">This order is finished.</p>;
  return (
    <div className="oc-actions">
      {forward && (
        <button
          type="button"
          className="oc-btn oc-btn--go"
          disabled={busy}
          onClick={() => move.mutate(forward)}
        >
          {move.isPending ? "Saving…" : ACTION_NAME[forward]}
        </button>
      )}
      {pending && (
        <button
          type="button"
          className={
            order.status === "delivered" ? "oc-btn oc-btn--go" : "oc-btn"
          }
          disabled={busy}
          onClick={() => collect.mutate()}
        >
          {collect.isPending ? "Saving…" : "Confirm cash collected"}
        </button>
      )}
      {next.includes("cancelled") && can("orders.cancel") && (
        <Confirm
          ask="Cancel order"
          title={`Cancel order ${orderRef(order.id)}?`}
          confirm="Cancel order"
          busy={busy}
          onConfirm={() => move.mutate("cancelled")}
        >
          The pieces go back into stock and {order.email} gets an email. This
          can’t be undone.
          {order.courierTracking &&
            " Bosta is not told: cancel the pickup with them too."}
          {order.paymentStatus === "collected" &&
            " The cash was collected, so you will owe a refund by hand."}
        </Confirm>
      )}
      {forward && API_MODE && (
        <p className="oc-quiet">The customer gets an email at each step.</p>
      )}
    </div>
  );
}

function Body({ order }: { order: AdminOrder }) {
  const can = useCan();
  const customers = useCustomers();
  const products = useProducts();
  const account = customers.data?.items.find(
    (item) => item.email.toLowerCase() === order.email.toLowerCase(),
  );
  const pieceFor = (sku: string, name: string) =>
    products.data?.find(
      (product) =>
        product.variants.some((variant) => variant.sku === sku) ||
        product.name.toLowerCase() === name.toLowerCase(),
    );
  return (
    <>
      <div className="oc-order-now">
        <Status status={order.status} />
        <Payment status={order.paymentStatus} />
        <strong>{money(order.totalMinor)}</strong>
      </div>
      <Actions order={order} />

      <section className="oc-block" aria-label="Pieces">
        <h3>Pieces</h3>
        <ul className="oc-lines">
          {order.items.map((item, index) => {
            const piece = pieceFor(item.sku, item.productName);
            return (
              <li key={`${item.sku}-${index}`}>
                <PiecePhoto slug={piece?.slug} src={piece?.imageUrl} />
                <div>
                  <strong>{displayName(item.productName)}</strong>
                  <small>
                    {item.color}, {item.size}
                    {item.sku && `. ${item.sku}`}
                  </small>
                </div>
                <span>
                  {item.quantity > 1 && `${item.quantity} × `}
                  {money(item.unitPriceMinor)}
                </span>
              </li>
            );
          })}
        </ul>
        <dl className="oc-sums">
          <div>
            <dt>Pieces</dt>
            <dd>{money(order.subtotalMinor)}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>{order.deliveryMinor ? money(order.deliveryMinor) : "Free"}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{money(order.totalMinor)}</dd>
          </div>
        </dl>
      </section>

      <section className="oc-block" aria-label="Customer and delivery">
        <h3>Customer and delivery</h3>
        <dl className="oc-facts">
          <div>
            <dt>Customer</dt>
            <dd>
              {account && can("customers.view") ? (
                <Link
                  to={`/admin/customers?customer=${encodeURIComponent(account.id)}`}
                >
                  {fullName(account) || account.email}
                </Link>
              ) : (
                "No account"
              )}
            </dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${order.email}`}>{order.email}</a>
            </dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>
              {order.phone ? (
                <a href={`tel:${order.phone.replace(/\s/g, "")}`}>
                  {order.phone}
                </a>
              ) : (
                "Not given"
              )}
            </dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>
              {order.deliverTo || "Not recorded"}
              {order.mapLink && (
                <>
                  {" "}
                  <a href={order.mapLink} target="_blank" rel="noreferrer">
                    Open the map pin
                  </a>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>Bosta number</dt>
            <dd>{order.courierTracking || "None recorded"}</dd>
          </div>
          {order.courierState && (
            <div>
              <dt>Bosta says</dt>
              <dd>{courierState(order.courierState)}</dd>
            </div>
          )}
        </dl>
      </section>
      <Timeline order={order} />
    </>
  );
}

export function OrderDrawer({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const query = useOrder(id);
  return (
    <Drawer
      title={`Order ${orderRef(id)}`}
      note={query.data && `Placed ${dayTime(query.data.createdAt)}`}
      onClose={onClose}
    >
      <Block query={query} rows={8}>
        {(order) => <Body order={order} />}
      </Block>
    </Drawer>
  );
}
