import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import { useAllProducts } from "../lib/catalog";
import { useCrewUi } from "../state/ui";
import { Dialog } from "../ui/Dialog";

export const PRIMARY_NAV = [
  { to: "/", label: "HOME", end: true },
  { to: "/shop", label: "SHOP", end: false },
  { to: "/about", label: "ABOUT US", end: true },
  { to: "/contact", label: "CONTACT US", end: true },
] as const;

export function useBagCount() {
  return useCommerceStore((state) =>
    state.cartLines.reduce((total, line) => total + line.quantity, 0),
  );
}

/** Counts read as two digits ("05", "00") in fixed-width figures. */
export const twoDigits = (value: number) => String(value).padStart(2, "0");

/** Pages that belong to the account item, so the header says where you are. */
const ACCOUNT_PATHS = ["/account", "/login", "/register", "/forgot-password", "/reset-password", "/saved", "/auth/callback"];
const CART_PATHS = ["/cart", "/checkout"];
const within = (path: string, roots: readonly string[]) =>
  roots.some((root) => path === root || path.startsWith(`${root}/`));

/** The count gives a short bump when it rises (a piece was added). */
function useBump(count: number) {
  const last = useRef(count);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (count > last.current) setBump((value) => value + 1);
    last.current = count;
  }, [count]);
  return bump;
}

export function Header({ overlay }: { overlay: boolean }) {
  const count = useBagCount();
  const user = useAuthStore(useShallow((state) => state.user));
  // Until the session is restored on load, neither label is shown, so a
  // signed-in visitor never sees "LOG IN" flash before "ACCOUNT".
  const known = useAuthStore((state) => state.initialized);
  const { openCart, menuOpen, setMenu } = useCrewUi();
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const { pathname } = useLocation();
  const inAccount = within(pathname, ACCOUNT_PATHS);
  const inCart = within(pathname, CART_PATHS);
  const inLooks = within(pathname, ["/looks"]);
  const bump = useBump(count);
  // How many pieces the shop holds, shown beside SHOP once the catalogue is in.
  const pieces = useAllProducts().data?.length;

  return (
    <header className={`hd${overlay ? " hd--overlay" : ""}`}>
      <div className="hd-row">
        <nav className="hd-nav" aria-label="Primary">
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
                <Link key={item.to} to={item.to} className="active" aria-current="page">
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
          MENU
        </button>
        <Link className="hd-logo" to="/" aria-label="CREW home">
          <img
            src="/images/brand/crew-logo-white.webp"
            alt="CREW"
            width={480}
            height={284}
          />
        </Link>
        <div className="hd-tools">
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
            <span className="hd-count" key={bump} data-bump={bump > 0 ? "" : undefined}>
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
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenu(false)}
            >
              {item.label}
            </NavLink>
          ))}
          <Link
            className={`sheet-account${inAccount ? " active" : ""}`}
            to={user ? "/account" : "/login"}
            aria-current={inAccount ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {user ? "ACCOUNT" : "LOG IN"}
          </Link>
        </nav>
      </Dialog>
    </header>
  );
}
