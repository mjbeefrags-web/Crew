import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { DemoOrder } from "../domain/commerce";
import { formatCurrency } from "../utils/formatCurrency";
import {
  fulfillmentEndpoint,
  sendOrderToFulfillment,
  type FulfillmentStatus,
} from "../lib/fulfillment";

type Props = {
  order: DemoOrder;
  loading?: boolean;
  apiMode?: boolean;
};

const SENT_KEY = "crewww-fulfillment-sent";

/** A kraft-carton terminal that rolls the receipt out into the cosmos. */
export function ReceiptMachine({ order, loading, apiMode }: Props) {
  const [fulfillment, setFulfillment] = useState<FulfillmentStatus>(
    fulfillmentEndpoint() ? "sending" : "not_configured",
  );

  useEffect(() => {
    if (!order || !fulfillmentEndpoint()) return;
    let sent: string[] = [];
    try {
      sent = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]");
    } catch {
      sent = [];
    }
    if (sent.includes(order.id)) {
      setFulfillment("sent");
      return;
    }
    let mounted = true;
    void sendOrderToFulfillment(order).then((status) => {
      if (!mounted) return;
      setFulfillment(status);
      if (status === "sent") {
        window.localStorage.setItem(
          SENT_KEY,
          JSON.stringify([...sent, order.id]),
        );
      }
    });
    return () => {
      mounted = false;
    };
  }, [order]);

  const ready = Boolean(order) && fulfillment !== "sending";

  return (
    <div className={`receipt-machine${ready ? " is-printing" : ""}`}>
      <div className="receipt-cosmos" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="receipt-eye" />
        <span className="receipt-orbit receipt-orbit--one" />
        <span className="receipt-orbit receipt-orbit--two" />
      </div>

      <div className="receipt-machine-body">
        <div className="receipt-machine-top">
          <span className="receipt-machine-brand">CREWWW / ORDER TERMINAL</span>
          <span className="receipt-machine-light" aria-hidden="true" />
        </div>

        <div className="carton" aria-hidden="true">
          <i className="carton-flap carton-flap--back" />
          <i className="carton-flap carton-flap--left" />
          <i className="carton-flap carton-flap--right" />
          <i className="carton-flap carton-flap--front" />
          <span className="carton-mark">CREWWW</span>
        </div>

        <div className="receipt-slot" aria-hidden="true">
          <i />
        </div>

        <div className="receipt-paper" role="status" aria-live="polite">
          {loading ? (
            <p className="receipt-line">READING YOUR ORDER…</p>
          ) : order ? (
            <>
              <p className="receipt-line receipt-line--brand">CREWWW</p>
              <p className="receipt-line receipt-line--title">
                ORDER {order.id.slice(0, 8).toUpperCase()}
              </p>
              <p className="receipt-line">{order.email}</p>
              <p className="receipt-line receipt-line--muted">
                {new Date(order.createdAt).toLocaleString()}
              </p>
              <span className="receipt-rule" />
              {order.lines.map((line, index) => (
                <p className="receipt-line" key={`${line.productId}-${index}`}>
                  {line.quantity} ×{" "}
                  {line.productId.replaceAll("-", " ").toUpperCase()}
                  <br />
                  <small>
                    {line.color} / {line.size}
                    {line.sku ? ` / ${line.sku}` : ""}
                  </small>
                </p>
              ))}
              <span className="receipt-rule" />
              <p className="receipt-line">
                SUBTOTAL {formatCurrency(order.subtotal, order.currency)}
              </p>
              <p className="receipt-line">
                DELIVERY {formatCurrency(order.delivery, order.currency)}
              </p>
              {order.discount > 0 && (
                <p className="receipt-line">
                  DISCOUNT −{formatCurrency(order.discount, order.currency)}
                </p>
              )}
              <p className="receipt-line receipt-line--total">
                TOTAL {formatCurrency(order.total, order.currency)}
              </p>
              <span className="receipt-rule" />
              <p className="receipt-line receipt-line--status">
                CASH ON DELIVERY · PAY WHEN IT ARRIVES
              </p>
              <p className="receipt-line receipt-line--muted">
                DELIVERED ACROSS EGYPT · ALL GOVERNORATES
              </p>
              <p className="receipt-line receipt-line--muted">
                {fulfillment === "sent"
                  ? "SENT TO FULFILLMENT ✓"
                  : fulfillment === "failed"
                    ? "FULFILLMENT RETRY REQUIRED"
                    : "ORDER CONFIRMED / AWAITING DISPATCH"}
              </p>
              <p className="receipt-line receipt-line--muted">
                {apiMode
                  ? "NO PAYMENT TAKEN ONLINE"
                  : "DEMO ORDER · NOTHING CHARGED"}
              </p>
            </>
          ) : (
            <p className="receipt-line">ORDER NOT AVAILABLE IN THIS SESSION.</p>
          )}
        </div>

        <div className="receipt-stamp" aria-hidden="true">
          CASH ON DELIVERY
        </div>
        <div className="receipt-machine-meta">EGYPT · NATIONWIDE DELIVERY</div>

        <div className="receipt-machine-actions">
          <span className="receipt-moving-button" aria-hidden="true">
            {ready ? "PRINTED" : "PRINTING"}
          </span>
          <Link
            className="primary-store-button"
            to={
              apiMode ? "/account/orders" : `/account/orders/${order?.id ?? ""}`
            }
          >
            VIEW ORDER ↗
          </Link>
          <Link className="text-link" to="/shop">
            BACK TO SHOP ↗
          </Link>
        </div>
      </div>
    </div>
  );
}
