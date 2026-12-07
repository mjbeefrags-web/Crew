import { Link } from "react-router-dom";
import { useCrewUi } from "../state/ui";
import { Dialog } from "../ui/Dialog";
import { CartLines, Totals, useCartView } from "./CartLines";
import { formatMinor } from "../lib/money";
import { FREE_STANDARD_FROM_MINOR } from "../lib/delivery";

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
            <p>Your cart is empty.</p>
            <Link className="btn btn--light" to="/shop" onClick={closeCart}>
              Shop the collection
            </Link>
          </div>
        ) : (
          <>
            <div className="drawer-scroll">
              <CartLines editable onNavigate={closeCart} />
            </div>
            <div className="drawer-foot">
              <Totals method="standard" />
              <p className="drawer-note">
                {toFree > 0
                  ? `Standard delivery is free from ${formatMinor(FREE_STANDARD_FROM_MINOR, summary.currency)}; ${formatMinor(toFree, summary.currency)} to go.`
                  : "Standard delivery is free on this order."}{" "}
                Pay in cash on delivery.
              </p>
              <Link className="btn btn--light" to="/checkout" onClick={closeCart}>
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
