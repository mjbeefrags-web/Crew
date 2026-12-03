import { Link } from "react-router-dom";
import { SacredSigil } from "./SacredSigil";

/**
 * One shared v2 nav bar for the whole site.
 * home / shop / new arrivals / drops (+ psychedelic) / about / contact.
 * No jump back to v1.
 */
export function V2Nav({ label = "Storefront v2" }: { label?: string }) {
  return (
    <nav aria-label={label}>
      <Link to="/">HOME</Link>
      <Link to="/v2/shop">SHOP</Link>
      <Link to="/v2/new-arrivals">NEW ARRIVALS</Link>
      <Link to="/v2/drops">DROPS</Link>
      <Link to="/v2/drops/psychedelic-minds">
        PSYCHEDELIC <span aria-hidden="true">⌄</span>
      </Link>
      <Link to="/v2/about">ABOUT US</Link>
      <Link to="/v2/contact">CONTACT US</Link>
      <span aria-hidden="true" className="v2-nav-sigil">
        <SacredSigil variant="iris" />
      </span>
    </nav>
  );
}
