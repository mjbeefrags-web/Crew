import { Link, NavLink } from "react-router-dom";

/**
 * The shared link set, used by the desktop bar and the phone drawer so both
 * always point at the same v2 routes. Deliberately short: HOME / SHOP /
 * ABOUT US / CONTACT US. (New arrivals, drops and the psychedelic popup
 * were removed from the bar; those pages stay reachable from the shop.)
 */
export function V2NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <NavLink to="/" end onClick={onNavigate}>
        HOME
      </NavLink>
      <NavLink to="/shop" onClick={onNavigate}>
        SHOP
      </NavLink>
      <NavLink to="/v2/about" onClick={onNavigate}>
        ABOUT US
      </NavLink>
      <NavLink to="/v2/contact" onClick={onNavigate}>
        CONTACT US
      </NavLink>
    </>
  );
}

/**
 * One shared v2 nav bar for the whole site. No jump back to v1.
 * `aria-current=page` marks the page you're in.
 */
export function V2Nav({ label = "Storefront v2" }: { label?: string }) {
  return (
    <nav aria-label={label} className="v2-nav">
      <V2NavLinks />
    </nav>
  );
}

// Re-export Link for consumers that still import it from this module.
export { Link };
