import { Link } from "react-router-dom";
import { NavLink, useLocation } from "react-router-dom";
import { SacredSigil } from "./SacredSigil";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";

/**
 * One shared v2 nav bar for the whole site.
 * home / shop / new arrivals / drops (+ psychedelic dropdown) / about / contact.
 * No jump back to v1. `aria-current=page` marks the page you're in.
 * Sacred geometry + eye, not decorative art; moons live in the ambient world.
 */
export function V2Nav({ label = "Storefront v2" }: { label?: string }) {
  const { pathname } = useLocation();
  const inRoom =
    pathname.startsWith("/v2/room") || pathname.startsWith("/v2/showroom");

  return (
    <nav aria-label={label} className="v2-nav">
      <span className="header-aura" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <span className="nav-eye" />
      </span>
      <span className="header-art-rail" aria-hidden="true">
        {psychedelicPieces.map((piece) => (
          <i
            key={piece.id}
            style={
              {
                "--rail-art": `url(${psychedelicThumb(piece.artwork)})`,
                "--rail-accent": piece.accent,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
      <NavLink to="/" end>
        HOME
      </NavLink>
      <NavLink to="/v2/shop">SHOP</NavLink>
      <NavLink to="/v2/new-arrivals">NEW ARRIVALS</NavLink>
      <NavLink to="/v2/drops" end>
        DROPS
      </NavLink>
      <span className="v2-psy-drop">
        <NavLink
          to="/v2/drops/psychedelic-minds"
          className={({ isActive }) =>
            `v2-psy-drop-trigger${isActive || inRoom ? " active" : ""}`
          }
        >
          PSYCHEDELIC <span aria-hidden="true">⌄</span>
        </NavLink>
        <span
          className="v2-psy-drop-menu"
          role="group"
          aria-label="Psychedelic drops"
        >
          <NavLink to="/v2/drops/psychedelic-minds" className="v2-psy-drop-all">
            <SacredSigil variant="iris" />
            <b>PSYCHEDELIC MINDS</b>
            <small>The room</small>
          </NavLink>
          {psychedelicPieces.map((piece, index) => (
            <Link
              key={piece.id}
              to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
              className="v2-psy-drop-item"
            >
              <SacredSigil variant="iris" />
              <span>
                <b>
                  Drop {index + 1} · {piece.name}
                </b>
                <small>{piece.world.name}</small>
              </span>
            </Link>
          ))}
        </span>
      </span>
      <NavLink to="/v2/about">ABOUT US</NavLink>
      <NavLink to="/v2/contact">CONTACT US</NavLink>
    </nav>
  );
}

// Re-export Link for consumers that still import it from this module.
export { Link };
