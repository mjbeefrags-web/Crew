import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import { useHydrated } from "../../lib/useHydrated";
import { useAllProducts } from "../lib/catalog";
import { psychedelicThumb } from "../../data/psychedelic";
import { editorials } from "../data/editorial";
import { useCrewUi } from "../state/ui";
import { Dialog } from "../ui/Dialog";
import { HoleMark } from "../ui/HoleMark";
import { readyGuide } from "./guideReady";

export const PRIMARY_NAV = [
  { to: "/", label: "HOME", end: true },
  { to: "/shop", label: "SHOP", end: false },
  { to: "/about", label: "ABOUT US", end: true },
  { to: "/contact", label: "CONTACT US", end: true },
] as const;

export function useBagCount() {
  const count = useCommerceStore((state) =>
    state.cartLines.reduce((total, line) => total + line.quantity, 0),
  );
  // The static pages were built with nobody's cart, so take them over saying
  // "00" too. Any other number and React threw the page away to redraw it,
  // for everyone who came back with something in their cart.
  return useHydrated() ? count : 0;
}

/** Counts read as two digits ("05", "00") in fixed-width figures. */
export const twoDigits = (value: number) => String(value).padStart(2, "0");

/** Pages that belong to the account item, so the header says where you are. */
const ACCOUNT_PATHS = [
  "/account",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/saved",
  "/auth/callback",
];
const CART_PATHS = ["/cart", "/checkout"];
const within = (path: string, roots: readonly string[]) =>
  roots.some((root) => path === root || path.startsWith(`${root}/`));

/** The count gives a short bump when it rises (a piece was added). */
function useBump(count: number) {
  const hydrated = useHydrated();
  const last = useRef(hydrated ? count : Number.POSITIVE_INFINITY);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    // What was already in the cart when the page opened isn't news.
    if (!hydrated) return;
    if (count > last.current) setBump((value) => value + 1);
    last.current = count;
  }, [count, hydrated]);
  return bump;
}

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * One underline for the primary links that slides to the current page, and a
 * dim one that follows the pointer as a preview of where a click goes. Both
 * are positioned with transforms set straight on the DOM, so moving the
 * pointer never re-renders React. Until this runs (prerendered page, no
 * script) each active link draws its own underline, as before.
 */
function useNavIndicator(deps: readonly unknown[]) {
  const nav = useRef<HTMLElement | null>(null);
  const shown = useRef(false);

  useIsoLayoutEffect(() => {
    const element = nav.current;
    if (!element) return undefined;
    const place = () => {
      const active = element.querySelector<HTMLElement>("a.active");
      if (!active) {
        element.dataset.ind = "off";
        shown.current = false;
        return;
      }
      // Appearing from nothing: jump there, slide only between links.
      if (!shown.current) element.dataset.ind = "still";
      element.style.setProperty("--ind-x", `${active.offsetLeft}px`);
      element.style.setProperty("--ind-w", `${active.offsetWidth}`);
      if (!shown.current) {
        shown.current = true;
        requestAnimationFrame(() => {
          if (element.dataset.ind === "still") element.dataset.ind = "live";
        });
      }
    };
    place();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, deps);

  useEffect(() => {
    const element = nav.current;
    if (!element) return undefined;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches)
      return undefined;
    const over = (event: PointerEvent) => {
      const link = (event.target as HTMLElement).closest<HTMLElement>("a");
      if (!link || !element.contains(link)) return;
      if (!element.dataset.hover) {
        // First hover: start under the link, not sliding in from elsewhere.
        element.style.setProperty("--hov-x", `${link.offsetLeft}px`);
        element.style.setProperty("--hov-w", `${link.offsetWidth}`);
        element.dataset.hover = "enter";
        requestAnimationFrame(() => {
          if (element.dataset.hover) element.dataset.hover = "on";
        });
        return;
      }
      element.style.setProperty("--hov-x", `${link.offsetLeft}px`);
      element.style.setProperty("--hov-w", `${link.offsetWidth}`);
    };
    const leave = () => {
      delete element.dataset.hover;
    };
    element.addEventListener("pointerover", over);
    element.addEventListener("pointerleave", leave);
    return () => {
      element.removeEventListener("pointerover", over);
      element.removeEventListener("pointerleave", leave);
    };
  }, []);

  return nav;
}

/** Marks the header once the page has scrolled, so it can lift off the page. */
function useScrolled(header: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = header.current;
    if (!element) return undefined;
    let frame = 0;
    const check = () => {
      frame = 0;
      const scrolled = window.scrollY > 8;
      if (scrolled) element.dataset.scrolled = "";
      else delete element.dataset.scrolled;
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", queue, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
    };
  }, [header]);
}

export function Header({ overlay }: { overlay: boolean }) {
  const count = useBagCount();
  const user = useAuthStore(useShallow((state) => state.user));
  // Until the session is restored on load, neither label is shown, so a
  // signed-in visitor never sees "LOG IN" flash before "ACCOUNT".
  const known = useAuthStore((state) => state.initialized);
  const { openCart, menuOpen, setMenu, guideOpen, setGuide } = useCrewUi();
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const { pathname } = useLocation();
  const inAccount = within(pathname, ACCOUNT_PATHS);
  const inCart = within(pathname, CART_PATHS);
  const inLooks = within(pathname, ["/looks"]);
  const bump = useBump(count);
  // How many pieces the shop holds, shown beside SHOP once the catalogue is in.
  const pieces = useAllProducts().data?.length;
  const headerRef = useRef<HTMLElement | null>(null);
  const navRef = useNavIndicator([pathname, pieces, inLooks]);
  useScrolled(headerRef);

  return (
    <header ref={headerRef} className={`hd${overlay ? " hd--overlay" : ""}`}>
      <div className="hd-row">
        <nav ref={navRef} className="hd-nav" aria-label="Primary">
          <span className="hd-ind hd-ind--hover" aria-hidden="true" />
          <span className="hd-ind" aria-hidden="true" />
          {PRIMARY_NAV.map((item) => {
            const tally =
              item.to === "/shop" && pieces ? (
                <sup className="hd-tally" aria-hidden="true">
                  {twoDigits(pieces)}
                </sup>
              ) : null;
            // The lineup is part of the shop, so SHOP stays marked there. A
            // NavLink would drop aria-current off its own route, hence Link.
            if (item.to === "/shop" && inLooks)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="active"
                  aria-current="page"
                >
                  {item.label}
                  {tally}
                </Link>
              );
            return (
              <NavLink key={item.to} to={item.to} end={item.end}>
                {item.label}
                {tally}
              </NavLink>
            );
          })}
        </nav>
        <button
          ref={menuButton}
          type="button"
          className="hd-menu"
          aria-expanded={menuOpen}
          aria-controls="crew-menu"
          onClick={() => setMenu(true)}
        >
          <span className="hd-menu-icon" aria-hidden="true">
            <i />
            <i />
          </span>
          MENU
        </button>
        <Link className="hd-logo" to="/" aria-label="CREW home">
          {/* The badge, filled in brand gold through its own shape, so a
              shine can sweep across it (crew.css: .logo-mark). */}
          <span className="logo-mark" aria-hidden="true" />
          {/* The badge's star catches the light now and then. */}
          <span className="logo-hole" aria-hidden="true" />
          <span className="logo-glint" aria-hidden="true" />
        </Link>
        <div className="hd-tools">
          {/* The black hole goes with you: press it to go anywhere. */}
          <button
            type="button"
            className="hd-hole"
            aria-label="Where to? Let the black hole take you"
            title="Where to?"
            aria-haspopup="dialog"
            aria-expanded={guideOpen}
            onPointerEnter={readyGuide}
            onFocus={readyGuide}
            onClick={() => setGuide(true)}
          >
            <HoleMark />
          </button>
          {/* Link, not NavLink: "current" covers every account page
              (login, register, reset, saved), not only this link's route. */}
          <Link
            className={`hd-account${inAccount ? " active" : ""}`}
            to={user ? "/account" : "/login"}
            aria-current={inAccount ? "page" : undefined}
            data-pending={known ? undefined : ""}
            aria-hidden={known ? undefined : true}
            tabIndex={known ? undefined : -1}
          >
            {user ? "ACCOUNT" : "LOG IN"}
          </Link>
          <button
            type="button"
            className="hd-cart"
            data-current={inCart ? "" : undefined}
            onClick={openCart}
            aria-label={`Cart, ${count} ${count === 1 ? "piece" : "pieces"}`}
          >
            CART{" "}
            <span
              className="hd-count"
              key={bump}
              data-bump={bump > 0 ? "" : undefined}
            >
              {twoDigits(count)}
            </span>
          </button>
        </div>
      </div>
      <Dialog
        open={menuOpen}
        onClose={() => setMenu(false)}
        label="Menu"
        variant="sheet"
      >
        <nav className="sheet-nav" id="crew-menu" aria-label="Menu">
          {PRIMARY_NAV.map((item, index) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenu(false)}
              style={{ "--i": index } as React.CSSProperties}
            >
              {item.label}
            </NavLink>
          ))}
          <Link
            style={{ "--i": PRIMARY_NAV.length } as React.CSSProperties}
            className={`sheet-account${inAccount ? " active" : ""}`}
            to={user ? "/account" : "/login"}
            aria-current={inAccount ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {user ? "ACCOUNT" : "LOG IN"}
          </Link>
        </nav>
        {/* Straight to any piece, by its print. */}
        <nav className="sheet-drop" aria-label="The five pieces">
          {editorials.map((piece, index) => (
            <Link
              key={piece.slug}
              to={`/shop/${piece.slug}`}
              aria-label={piece.title}
              onClick={() => setMenu(false)}
              style={
                { "--i": index, "--tint": piece.tint } as React.CSSProperties
              }
            >
              <img
                src={psychedelicThumb(piece.artwork)}
                alt=""
                width={120}
                height={162}
                decoding="async"
              />
            </Link>
          ))}
        </nav>
      </Dialog>
    </header>
  );
}
