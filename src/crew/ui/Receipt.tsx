import { useState, type CSSProperties } from "react";
import { receiptImage, saveReceipt } from "../lib/receiptImage";
import type { DemoOrder, OrderLine } from "../../domain/commerce";
import { formatPrice } from "../lib/money";
import { orderStatusLabel } from "./OrderProgress";

/**
 * The order receipt, printed out of a small machine when the order page
 * opens: the paper feeds down out of a lit slot in short pulls (as a
 * thermal printer does), the machine hums while it prints, and the paper
 * settles with a little swing once it is out. Everything on the paper is
 * the order as the API returned it. Still, and already printed, for reduced
 * motion (crew.css, s33).
 */

/** A barcode from the order id: one bar per hex digit, widths 1 to 4 px. */
function bars(id: string) {
  return id
    .replace(/[^0-9a-f]/gi, "")
    .slice(0, 28)
    .split("")
    .map((digit) => (parseInt(digit, 16) % 4) + 1);
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function Receipt({
  order,
  lineName,
}: {
  order: DemoOrder;
  lineName: (line: OrderLine) => string;
}) {
  const ref = order.id.slice(0, 8).toUpperCase();
  const rows = order.lines.length + (order.address?.length ?? 0);
  const [saved, setSaved] = useState<"" | "working" | "saved" | "shared">("");
  const save = async () => {
    setSaved("working");
    try {
      const image = await receiptImage(
        order,
        lineName,
        orderStatusLabel(order.serverStatus),
      );
      const result = await saveReceipt(image, `crew-order-${ref}.png`);
      setSaved(result === "cancelled" ? "" : result);
    } catch {
      setSaved("");
    }
  };
  return (
    <section className="receipt-stage" aria-labelledby="receipt-title">
      <div className="receipt-machine" aria-hidden="true">
        <span className="receipt-led" />
        <span className="receipt-brand">CREW</span>
        <span className="receipt-slot" />
      </div>
      <div className="receipt-window">
        <article
          className="receipt"
          // Longer receipts take a little longer to print.
          style={{ "--rows": rows } as CSSProperties}
        >
          <header className="receipt-head">
            <span className="star-mark" aria-hidden="true" />
            <h2 id="receipt-title">Order placed</h2>
            <p>{when(order.createdAt)}</p>
          </header>
          <dl className="receipt-meta">
            <div>
              <dt>Order</dt>
              <dd>{ref}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{orderStatusLabel(order.serverStatus)}</dd>
            </div>
          </dl>
          <ul className="receipt-lines">
            {order.lines.map((line, index) => (
              <li key={`${line.sku ?? line.productId}-${index}`}>
                <span className="receipt-item">
                  {lineName(line)}
                  <small>
                    {line.color}, {line.size} × {line.quantity}
                  </small>
                </span>
                {line.unitPrice !== undefined && (
                  <span>
                    {formatPrice(
                      line.unitPrice * line.quantity,
                      order.currency,
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <dl className="receipt-totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{formatPrice(order.subtotal, order.currency)}</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>
                {order.delivery === 0
                  ? "Free"
                  : formatPrice(order.delivery, order.currency)}
              </dd>
            </div>
            <div className="receipt-total">
              <dt>To pay in cash</dt>
              <dd>{formatPrice(order.total, order.currency)}</dd>
            </div>
          </dl>
          {order.address && (
            <div className="receipt-block">
              <h3>Delivering to</h3>
              {order.address.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          <div className="receipt-block">
            <h3>Courier calls</h3>
            <p>{order.phone ?? "The phone you gave at checkout"}</p>
          </div>
          <div className="receipt-block">
            <h3>Confirmation sent to</h3>
            <p>{order.email}</p>
          </div>
          <div className="receipt-code" aria-hidden="true">
            {bars(order.id).map((width, index) => (
              <span key={index} style={{ width }} />
            ))}
          </div>
          <p className="receipt-thanks">Thank you for wearing CREW.</p>
        </article>
      </div>
      <button
        type="button"
        className="receipt-save link"
        onClick={() => void save()}
        disabled={saved === "working"}
      >
        {saved === "saved"
          ? "Saved to your downloads"
          : saved === "shared"
            ? "Shared"
            : "Save the receipt as a picture"}
      </button>
    </section>
  );
}
