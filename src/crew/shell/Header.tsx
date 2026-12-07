import { useRef } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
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

export function Header({ overlay }: { overlay: boolean }) {
  const count = useBagCount();
  const user = useAuthStore((state) => state.user);
  const { openCart, menuOpen, setMenu } = useCrewUi();
  const menuButton = useRef<HTMLButtonElement | null>(null);

  return (
    <header className={`hd${overlay ? " hd--overlay" : ""}`}>
      <div className="hd-row">
        <nav className="hd-nav" aria-label="Primary">
          {PRIMARY_NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              {item.label}
            </NavLink>
          ))}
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
            src="/images/brand/crew-logo-white.png"
            alt="CREW"
            width={800}
            height={460}
          />
        </Link>
        <div className="hd-tools">
          <NavLink className="hd-account" to={user ? "/account" : "/login"}>
            {user ? "ACCOUNT" : "ACCOUNT / LOG IN"}
          </NavLink>
          <button
            type="button"
            className="hd-cart"
            onClick={openCart}
            aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}
          >
            CART <span className="hd-count">{count}</span>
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
          <NavLink
            className="sheet-account"
            to={user ? "/account" : "/login"}
            onClick={() => setMenu(false)}
          >
            {user ? "ACCOUNT" : "ACCOUNT / LOG IN"}
          </NavLink>
        </nav>
      </Dialog>
    </header>
  );
}
