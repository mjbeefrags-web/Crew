import { useEffect, useRef, useState } from "react";
import { lineKey } from "../lib/lineKey";
import { pullFrames } from "../lib/pullIn";
import { Link } from "react-router-dom";
import type { CartLine } from "../../domain/commerce";
import type { Product } from "../../domain/product";
import { useCommerceStore } from "../../state/commerceStore";
import {
  hasBakedLabel,
  photoAt,
  photoFor,
  productTitle,
} from "../data/editorial";
import { stockFor, unitPrice, useAllProducts } from "../lib/catalog";
import { deliveryMinor, type DeliveryMethod } from "../lib/delivery";
import { formatMinor, formatPrice, toMinor } from "../lib/money";

export type CartSummary = {
  subtotalMinor: number;
  currency: string;
  count: number;
  missing: number;
};

export function summarise(
  lines: readonly CartLine[],
  products: readonly Product[],
): CartSummary {
  let subtotalMinor = 0;
  let currency = products[0]?.currency ?? "USD";
  let missing = 0;
  let count = 0;
  for (const line of lines) {
    const product = products.find((item) => item.id === line.productId);
    count += line.quantity;
    if (!product) {
      missing += 1;
      continue;
    }
    currency = product.currency;
    subtotalMinor += toMinor(unitPrice(product)) * line.quantity;
  }
  return { subtotalMinor, currency, count, missing };
}

export function useCartView() {
  const lines = useCommerceStore((state) => state.cartLines);
  const products = useAllProducts();
  const items = products.data ?? [];
  return {
    lines,
    products: items,
    loading: products.isPending,
    error: products.isError,
    summary: summarise(lines, items),
  };
}

function LineImage({ src }: { src: string | undefined }) {
  return (
    <img
      className={src && hasBakedLabel(src) ? "photo--crop-label" : undefined}
      src={src && photoAt(src, 480)}
      alt=""
      width={160}
      height={160}
      loading="lazy"
    />
  );
}

// Which line was added last, and when: a store subscription, so it is known
// even when the list that shows it mounts afterwards (the cart drawer).
let lastAdded: { key: string; at: number } | null = null;
if (typeof window !== "undefined") {
  useCommerceStore.subscribe((state, before) => {
    const old = new Set(
      before.cartLines.map((line) =>
        lineKey(line.productId, line.color, line.size),
      ),
    );
    const added = state.cartLines.find(
      (line) => !old.has(lineKey(line.productId, line.color, line.size)),
    );
    if (added)
      lastAdded = {
        key: lineKey(added.productId, added.color, added.size),
        at: performance.now(),
      };
  });
}
const justAdded = (keys: readonly string[]) =>
  lastAdded &&
  performance.now() - lastAdded.at < 1500 &&
  keys.includes(lastAdded.key)
    ? lastAdded.key
    : null;

/** Line list shared by the drawer, the cart page and checkout. */
export function CartLines({
  editable,
  onNavigate,
}: {
  editable: boolean;
  onNavigate?: () => void;
}) {
  const { lines, products, loading } = useCartView();
  const setQuantity = useCommerceStore((state) => state.setLineQuantity);
  const removeLine = useCommerceStore((state) => state.removeCartLine);
  const addLine = useCommerceStore((state) => state.addCartLine);
  const list = useRef<HTMLUListElement | null>(null);

  // The piece just added (the drawer usually opens with it) orbits in.
  const keys = lines.map((line) =>
    lineKey(line.productId, line.color, line.size),
  );
  const [arrived] = useState(() => justAdded(keys));
  const [fresh, setFresh] = useState(arrived);
  useEffect(() => {
    const next = justAdded(keys);
    if (next && next !== fresh) setFresh(next);
  });

  // A removed piece falls into the hole, and can be brought back for a while.
  const [undo, setUndo] = useState<{
    line: (typeof lines)[number];
    title: string;
  } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), 7000);
    return () => window.clearTimeout(id);
  }, [undo]);
  const remove = (index: number, title = "That piece") => {
    const line = lines[index];
    if (!line) return;
    const row = list.current?.querySelector<HTMLElement>(
      `[data-line="${lineKey(line.productId, line.color, line.size)}"]`,
    );
    const done = () => {
      removeLine(index);
      setUndo({ line, title });
    };
    if (!row || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return done();
    const box = row.getBoundingClientRect();
    // Into a hole just past the row's right edge, toward the cart count.
    const fall = row.animate(
      pullFrames({ x: box.width * 0.55, y: -box.height * 0.2 }, "in", 7),
      { duration: 380, easing: "linear", fill: "forwards" },
    );
    fall.onfinish = done;
  };

  return (
    <>
      <ul className="lines" ref={list}>
        {lines.map((line, index) => {
          const product = products.find((item) => item.id === line.productId);
          const key = lineKey(line.productId, line.color, line.size);
          if (!product)
            return (
              <li className="line line--missing" key={key}>
                <p>
                  {loading
                    ? "Loading this piece…"
                    : "This piece is no longer available."}
                </p>
                {editable && !loading && (
                  <button
                    type="button"
                    className="link line-remove"
                    onClick={() => remove(index)}
                  >
                    Remove
                  </button>
                )}
              </li>
            );
          const title = productTitle(product.name);
          const stock = stockFor(product, line.color, line.size);
          const atLimit = stock !== undefined && line.quantity >= stock;
          return (
            <li
              className="line"
              key={key}
              data-line={key}
              data-arrived={fresh === key ? "" : undefined}
            >
              <Link
                className="line-media"
                to={`/shop/${product.slug}`}
                onClick={onNavigate}
                tabIndex={-1}
                aria-hidden="true"
              >
                <LineImage
                  src={photoFor(product.slug, line.color, product.imageUrl)}
                />
              </Link>
              <div className="line-body">
                <Link
                  className="line-name"
                  to={`/shop/${product.slug}`}
                  onClick={onNavigate}
                >
                  {title}
                </Link>
                <span className="line-meta">
                  {line.color}, size {line.size}
                </span>
                {editable ? (
                  <div className="line-actions">
                    <div
                      className="qty"
                      role="group"
                      aria-label={`Quantity of ${title}`}
                    >
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={line.quantity <= 1}
                        onClick={() => setQuantity(index, line.quantity - 1)}
                      >
                        −
                      </button>
                      <output aria-live="polite">{line.quantity}</output>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={atLimit}
                        onClick={() => setQuantity(index, line.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className="link line-remove"
                      onClick={() => remove(index, title)}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span className="line-meta">Quantity {line.quantity}</span>
                )}
                {atLimit && editable && (
                  <span className="line-note">
                    That is all we have in this size.
                  </span>
                )}
              </div>
              <span className="line-price">
                {formatPrice(
                  unitPrice(product) * line.quantity,
                  product.currency,
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {undo && editable && (
        <p className="line-undo" role="status">
          <span>{undo.title} is out of your cart.</span>
          <button
            type="button"
            className="link"
            onClick={() => {
              addLine(undo.line);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </p>
      )}
    </>
  );
}

/** The shop's own figures, when they differ from the ones on the page. */
export type Quote = {
  subtotalMinor: number;
  deliveryMinor: number;
  totalMinor: number;
  currency: string;
};

export function Totals({
  method,
  showDelivery = true,
  quote,
}: {
  method: DeliveryMethod;
  showDelivery?: boolean;
  quote?: Quote | null;
}) {
  const view = useCartView();
  const summary = quote ?? view.summary;
  const delivery =
    quote?.deliveryMinor ?? deliveryMinor(summary.subtotalMinor, method);
  return (
    <dl className="totals">
      <div>
        <dt>Subtotal</dt>
        <dd>{formatMinor(summary.subtotalMinor, summary.currency)}</dd>
      </div>
      {showDelivery && (
        <div>
          <dt>
            Delivery <span className="totals-note">Standard</span>
          </dt>
          <dd>
            {delivery === 0 ? "Free" : formatMinor(delivery, summary.currency)}
          </dd>
        </div>
      )}
      <div className="totals-grand">
        <dt>Total</dt>
        <dd>
          {formatMinor(
            summary.subtotalMinor + (showDelivery ? delivery : 0),
            summary.currency,
          )}
        </dd>
      </div>
    </dl>
  );
}
