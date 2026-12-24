import { useRef } from "react";
import { Link } from "react-router-dom";
import { useScenePause } from "../lib/useScenePause";
import { editorials } from "../data/editorial";
import { DropSignup } from "../ui/DropSignup";

export function Footer() {
  // The logo's shine loops only while the footer is on screen.
  const root = useRef<HTMLElement | null>(null);
  useScenePause(root);
  return (
    <footer ref={root} className="ft">
      <div className="ft-top">
        <span className="logo-shine">
          <span className="ft-mark logo-mark" role="img" aria-label="CREW" />
          <span className="logo-hole" aria-hidden="true" />
          <span className="logo-glint" aria-hidden="true" />
        </span>
        <DropSignup />
      </div>
      <div className="ft-cols">
        <nav aria-label="Shop">
          <h2>Shop</h2>
          <Link to="/shop">All pieces</Link>
          <Link to="/looks">The lineup</Link>
          <Link to="/shop?sort=newest">Newest</Link>
          <Link to="/saved">Saved pieces</Link>
        </nav>
        <nav aria-label="Worlds">
          <h2>Worlds</h2>
          {editorials.map(({ slug, world }) => (
            <Link key={slug} to={`/shop/${slug}#world`}>
              {world}
            </Link>
          ))}
        </nav>
        <nav aria-label="Help">
          <h2>Help</h2>
          <Link to="/find-order">Find my order</Link>
          <Link to="/delivery">Delivery</Link>
          <Link to="/returns">Returns</Link>
          <Link to="/contact">Contact us</Link>
        </nav>
        <nav aria-label="Account">
          <h2>Account</h2>
          <Link to="/account">Account</Link>
          <Link to="/account/orders">Orders</Link>
          <Link to="/cart">Cart</Link>
        </nav>
        <nav aria-label="Legal">
          <h2>Legal</h2>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
      <p className="ft-base">
        © {new Date().getFullYear()} CREW. Delivery in Egypt, cash on delivery.
      </p>
    </footer>
  );
}
