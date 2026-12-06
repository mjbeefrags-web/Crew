import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useDialogFocus } from "../lib/useDialogFocus";
import { V2MushroomCrew } from "./V2MushroomCrew";
import { V2MobileMenu } from "./V2MobileMenu";
import { V2Nav, V2NavBackdrop } from "./V2Nav";

/**
 * The one v2 header.
 *
 * Old-site silhouette and size: a 76px bar (65px on phones), artwork rail and
 * aura filling the whole surface, navigation on the left, wordmark in the
 * middle with the mushroom pair in front of it, utilities on the right.
 * Below 1100px the links move into a full-screen index so the bar keeps the
 * same height instead of growing a second row.
 */
export function V2Header({
  bagCount,
  onBagOpen,
  accountTo = "/v2/account",
}: {
  bagCount: number;
  onBagOpen?: () => void;
  accountTo?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuPanelRef = useRef<HTMLDivElement | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useDialogFocus(
    menuOpen,
    () => setMenuOpen(false),
    menuPanelRef,
    menuButtonRef,
  );

  return (
    <>
      <header className="v2-header">
        <V2NavBackdrop />
        <button
          ref={menuButtonRef}
          className="v2-menu-toggle"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="v2-mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="v2-menu-glyph" aria-hidden="true">
            <i />
            <i />
          </span>
          {menuOpen ? "CLOSE" : "MENU"}
        </button>
        <V2Nav />
        <Link to="/" className="v2-wordmark" aria-label="CREW home">
          <img
            className="v2-wordmark-mark"
            src="/media/worlds/bubble-mark.webp"
            alt=""
            width={700}
            height={327}
            aria-hidden="true"
          />
          <V2MushroomCrew />
        </Link>
        <div className="v2-header-actions">
          <Link className="v2-header-icon" to="/v2/search" aria-label="Search">
            ⌕
          </Link>
          <NavLink
            className="v2-header-icon"
            to={accountTo}
            aria-label="Your account"
          >
            ◔
          </NavLink>
          {onBagOpen ? (
            <button
              type="button"
              className="v2-header-bag"
              onClick={onBagOpen}
              aria-label={`Open bag, ${bagCount} items`}
            >
              Bag ({bagCount})
              <span className="bag-count v2-visually-hidden">{bagCount}</span>
            </button>
          ) : (
            <Link
              className="v2-header-bag"
              to="/v2/cart"
              aria-label={`Bag, ${bagCount} items`}
            >
              Bag ({bagCount})
              <span className="bag-count v2-visually-hidden">{bagCount}</span>
            </Link>
          )}
        </div>
      </header>
      {menuOpen && (
        <V2MobileMenu
          panelRef={menuPanelRef}
          onClose={() => setMenuOpen(false)}
          bagCount={bagCount}
        />
      )}
    </>
  );
}
