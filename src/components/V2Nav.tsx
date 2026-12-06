import {
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
} from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { SacredSigil } from "./SacredSigil";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";

/**
 * The living backdrop of the header: blurred artwork rail, colour auras and
 * the watching eye. Kept out of the `<nav>` so it can fill the whole bar.
 */
export function V2NavBackdrop() {
  return (
    <>
      <span className="header-aura v2-header-aura" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <span className="nav-eye" />
        <span className="nav-eye-plants">
          <b>✧</b>
          <b>✦</b>
          <b>✧</b>
        </span>
      </span>
      <span className="header-art-rail v2-header-art" aria-hidden="true">
        {psychedelicPieces.map((piece) => (
          <i
            key={piece.id}
            style={
              {
                "--rail-art": `url(${psychedelicThumb(piece.artwork)})`,
                "--rail-accent": piece.accent,
              } as CSSProperties
            }
          />
        ))}
      </span>
    </>
  );
}

/**
 * The shared link set, used by the desktop bar and the phone drawer so both
 * always point at the same v2 routes.
 */
export function V2NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const inRoom =
    pathname.startsWith("/v2/room") || pathname.startsWith("/v2/showroom");
  // The psychedelic popup opens on hover/focus for pointers, and on first
  // tap for touch (where hover does not exist): the first tap opens it, the
  // second follows the link. `aria-expanded` always tells the truth. A
  // dedicated ref is needed because touch synthesizes mouseenter before
  // click, which would otherwise make the first tap look like the second.
  const [psyOpen, setPsyOpen] = useState(false);
  const openedByTap = useRef(false);

  const closePsy = () => {
    openedByTap.current = false;
    setPsyOpen(false);
  };

  const onPsyClick = (event: MouseEvent) => {
    if (
      !openedByTap.current &&
      typeof window !== "undefined" &&
      window.matchMedia("(hover: none)").matches
    ) {
      event.preventDefault();
      openedByTap.current = true;
      setPsyOpen(true);
      return;
    }
    onNavigate?.();
  };

  const onPsyBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      closePsy();
    }
  };

  return (
    <>
      <NavLink to="/" end onClick={onNavigate}>
        HOME
      </NavLink>
      <NavLink to="/shop" onClick={onNavigate}>
        SHOP
      </NavLink>
      <NavLink to="/v2/new-arrivals" onClick={onNavigate}>
        NEW ARRIVALS
      </NavLink>
      <NavLink to="/v2/drops" end onClick={onNavigate}>
        DROPS
      </NavLink>
      <span
        className={`v2-psy-drop${psyOpen ? " is-open" : ""}`}
        onMouseEnter={() => setPsyOpen(true)}
        onMouseLeave={closePsy}
        onFocus={() => setPsyOpen(true)}
        onBlur={onPsyBlur}
        onKeyDown={(event) => {
          if (event.key === "Escape") closePsy();
        }}
      >
        <NavLink
          to="/v2/drops/psychedelic-minds"
          onClick={onPsyClick}
          aria-haspopup="true"
          aria-expanded={psyOpen}
          className={({ isActive }) =>
            `v2-psy-drop-trigger${isActive || inRoom ? " active" : ""}`
          }
        >
          PSYCHEDELIC{" "}
          <span className="v2-psy-drop-chevron" aria-hidden="true">
            ⌄
          </span>
        </NavLink>
        <span
          className="v2-psy-drop-menu"
          role="group"
          aria-label="Psychedelic drops"
        >
          <NavLink
            to="/v2/drops/psychedelic-minds"
            className="v2-psy-drop-all"
            onClick={onNavigate}
          >
            <SacredSigil variant="iris" />
            <span>
              <b>PSYCHEDELIC MINDS</b>
              <small>The room</small>
            </span>
          </NavLink>
          {psychedelicPieces.map((piece, index) => (
            <Link
              key={piece.id}
              to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
              className="v2-psy-drop-item"
              style={{ "--accent": piece.accent } as CSSProperties}
              onClick={onNavigate}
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
 * One shared v2 nav bar for the whole site.
 * home / shop / new arrivals / drops (+ psychedelic dropdown) / about / contact.
 * No jump back to v1. `aria-current=page` marks the page you're in.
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
