import type { RefObject } from "react";
import { Link, NavLink } from "react-router-dom";

/**
 * Full-screen phone/tablet index: the same short v2 link set as the desktop
 * bar (HOME / SHOP / ABOUT US / CONTACT US), so the header itself can stay
 * one row tall.
 */
export function V2MobileMenu({
  onClose,
  bagCount,
  panelRef,
}: {
  onClose: () => void;
  bagCount: number;
  panelRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className="v2-mobile-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Site menu"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="v2-mobile-panel" id="v2-mobile-navigation" ref={panelRef}>
        <div className="v2-mobile-head">
          <p>CREWWW / INDEX</p>
          <button
            type="button"
            className="v2-mobile-close"
            aria-label="Close menu"
            onClick={onClose}
          >
            CLOSE <span aria-hidden="true">×</span>
          </button>
        </div>

        <nav className="v2-mobile-links" aria-label="Mobile navigation">
          <NavLink to="/" end onClick={onClose}>
            HOME <span aria-hidden="true">↗</span>
          </NavLink>
          <NavLink to="/shop" onClick={onClose}>
            SHOP <span aria-hidden="true">↗</span>
          </NavLink>
          <NavLink to="/v2/about" onClick={onClose}>
            ABOUT US <span aria-hidden="true">↗</span>
          </NavLink>
          <NavLink to="/v2/contact" onClick={onClose}>
            CONTACT US <span aria-hidden="true">↗</span>
          </NavLink>
        </nav>

        <div className="v2-mobile-foot">
          <Link to="/v2/search" onClick={onClose}>
            SEARCH
          </Link>
          <Link to="/v2/account" onClick={onClose}>
            ACCOUNT
          </Link>
          <Link to="/v2/cart" onClick={onClose}>
            BAG ({bagCount})
          </Link>
        </div>
      </div>
    </div>
  );
}
