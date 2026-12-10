import { EmptyHole } from "../ui/EmptyHole";
import { useId } from "react";
import { Link } from "react-router-dom";
import {
  hasBakedLabel,
  photoAt,
  photoFor,
  productTitle,
} from "../data/editorial";
import { isSoldOut, unitPrice } from "../lib/catalog";
import { useCrewUi } from "../state/ui";
import { Price } from "../ui/Price";
import { leadColour } from "../ui/ProductCard";
import { Dialog } from "../ui/Dialog";
import { CartLines, Totals, useCartView } from "./CartLines";
import { formatMinor } from "../lib/money";
import { FREE_STANDARD_FROM_MINOR } from "../lib/delivery";

/**
 * The pieces of the drop that are not in the cart yet, from the live
 * catalogue. Links only: a size has to be chosen on the product page.
 */
export function RestOfTheDrop({
  onNavigate,
  title = "The rest of the drop",
  limit = 4,
  level = 3,
}: {
  onNavigate?: () => void;
  title?: string;
  limit?: number;
  level?: 2 | 3;
}) {
  const { lines, products } = useCartView();
  const id = useId();
  const rest = products
    .filter(
      (product) =>
        !isSoldOut(product) &&
        !lines.some((line) => line.productId === product.id),
    )
    .slice(0, limit);
  if (rest.length === 0) return null;
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className="drawer-more" aria-labelledby={id}>
      <Heading id={id}>{title}</Heading>
      <ul>
        {rest.map((product) => {
          const photo = photoFor(
            product.slug,
            leadColour(product),
            product.imageUrl,
          );
          const title = productTitle(product.name);
          return (
            <li key={product.id}>
              <Link to={`/shop/${product.slug}`} onClick={onNavigate}>
                <span className="drawer-more-media">
                  <img
                    className={
                      photo && hasBakedLabel(photo)
                        ? "photo--crop-label"
                        : undefined
                    }
                    src={photo && photoAt(photo, 480)}
                    alt=""
                    width={160}
                    height={200}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <span className="drawer-more-name">{title}</span>
                <Price
                  amount={unitPrice(product)}
                  currency={product.currency}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CartDrawer() {
  const { cartOpen, closeCart } = useCrewUi();
  const { lines, summary } = useCartView();
  const toFree = FREE_STANDARD_FROM_MINOR - summary.subtotalMinor;
  return (
    <Dialog open={cartOpen} onClose={closeCart} label="Cart" variant="drawer">
      <div className="drawer">
        <h2 className="drawer-title">
          Cart <span>{summary.count}</span>
        </h2>
        {lines.length === 0 ? (
          <div className="drawer-empty">
            <EmptyHole />
            <p>Your cart is empty.</p>
            <Link className="btn btn--light" to="/shop" onClick={closeCart}>
              Shop the collection
            </Link>
          </div>
        ) : (
          <>
            <div className="drawer-scroll">
              <CartLines editable onNavigate={closeCart} />
              <RestOfTheDrop onNavigate={closeCart} />
            </div>
            <div className="drawer-foot">
              <Totals method="standard" />
              <p className="drawer-note">
                {toFree > 0
                  ? `Standard delivery is free from ${formatMinor(FREE_STANDARD_FROM_MINOR, summary.currency)}; ${formatMinor(toFree, summary.currency)} to go.`
                  : "Standard delivery is free on this order."}{" "}
                Pay in cash on delivery.
              </p>
              <Link
                className="btn btn--light"
                to="/checkout"
                onClick={closeCart}
              >
                Checkout
              </Link>
              <Link className="btn btn--line" to="/cart" onClick={closeCart}>
                View cart
              </Link>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
