import type { RefObject } from "react";
import { Link, NavLink } from "react-router-dom";
import { SacredSigil } from "./SacredSigil";
import { psychedelicPieces } from "../data/psychedelic";

/**
 * Full-screen phone/tablet index. It is the same v2 link set as the desktop
 * bar, plus the five drop worlds, so the header itself can stay one row tall.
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
        <span className="v2-mobile-sigil" aria-hidden="true">
          <SacredSigil variant="iris" />
        </span>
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
          <NavLink to="/v2/new-arrivals" onClick={onClose}>
            NEW ARRIVALS <span aria-hidden="true">↗</span>
          </NavLink>
          <NavLink to="/v2/drops" end onClick={onClose}>
            DROPS <span aria-hidden="true">↗</span>
          </NavLink>

          <details className="v2-mobile-drop">
            <summary>
              PSYCHEDELIC <span aria-hidden="true">⌄</span>
            </summary>
            <div className="v2-mobile-drop-list">
              <NavLink to="/v2/drops/psychedelic-minds" onClick={onClose}>
                <b>PSYCHEDELIC MINDS</b>
                <small>The room</small>
              </NavLink>
              {psychedelicPieces.map((piece, index) => (
                <Link
                  key={piece.id}
                  to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
                  onClick={onClose}
                >
                  <b>
                    Drop {index + 1} · {piece.name}
                  </b>
                  <small>{piece.world.name}</small>
                </Link>
              ))}
            </div>
          </details>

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
