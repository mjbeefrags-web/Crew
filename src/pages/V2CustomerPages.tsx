import { useRef } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { useScrollReveal } from "../lib/useScrollReveal";
import { V2Atmosphere } from "../components/V2Atmosphere";
import type { SystemVariant } from "../components/V2SolarSystem";
import { V2Nav } from "../components/V2Nav";
import { Toast } from "../components/Toast";
import { useCommerceStore } from "../state/commerceStore";
import { useUiStore } from "../state/uiStore";
import {
  AccountPage,
  AuthPage,
  CartPage,
  CheckoutPage,
  OAuthCallbackPage,
  OrderConfirmationPage,
  WishlistPage,
} from "./CommercePages";
import "../styles/v2.css";

/**
 * Storefront v2 customer pages.
 *
 * "Recreate the pages of customer with what we already have but new." These
 * reuse the working v1 commerce + auth implementations verbatim (cart
 * persistence, inventory, order creation, Bosta, social sign-in, account
 * sections) inside a calm v2 shell. No faked data. No changed policy. No
 * invented COD/delivery wording. No v1 styling removed from v1 — only the v2
 * pages are re-skinned.
 *
 * COD/policy wording intentionally left to the existing copy + policies; this
 * file does not invent COD fees, delivery estimates, returns, or shipping.
 */
export function V2CustomerShell({
  title,
  eyebrow,
  atmosphere = "commerce",
  children,
}: {
  title: string;
  eyebrow?: string;
  atmosphere?: SystemVariant;
  children: ReactNode;
}) {
  // The wrapped v1 pages carry `[data-reveal]` sections, which start at
  // opacity 0 until `.is-visible` is added. SiteLayout is not used here, so the
  // v2 shell has to run the reveal observer itself or the page paints blank.
  const mainRef = useRef<HTMLElement | null>(null);
  useScrollReveal(mainRef);
  const notice = useUiStore((state) => state.notice);
  const clearNotice = useUiStore((state) => state.clearNotice);
  const cartLines = useCommerceStore((state) => state.cartLines);
  const bagCount = cartLines.reduce((total, line) => total + line.quantity, 0);

  return (
    <div className="v2 v2-commerce">
      <a className="v2-skip" href="#main-content">
        Skip to content
      </a>
      <V2Atmosphere variant={atmosphere} />
      <header className="v2-header">
        <Link to="/" className="v2-wordmark" aria-label="CREWWW home">
          CREWWW<sup>®</sup>
        </Link>
        <V2Nav label="Storefront v2" />
        <div className="v2-header-actions">
          <Link to="/search" aria-label="Search">
            ⌕
          </Link>
          <NavLink to="/v2/account" aria-label="Your account">
            ◔
          </NavLink>
          <NavLink to="/v2/cart" aria-label={`Bag, ${bagCount} items`}>
            Bag ({bagCount})
          </NavLink>
        </div>
      </header>
      <main
        id="main-content"
        className="v2-commerce-main"
        ref={mainRef}
        tabIndex={-1}
      >
        {eyebrow && <p className="v2-eyebrow">{eyebrow}</p>}
        <h1 className="v2-visually-hidden">{title}</h1>
        {children}
      </main>
      <footer className="v2-footer">
        <div className="v2-footer-bottom">
          <span>CREWWW</span>
          <span>Storefront v2</span>
        </div>
      </footer>
      <Toast message={notice} onClose={clearNotice} />
    </div>
  );
}

export function V2CartPage() {
  return (
    <V2CustomerShell title="Cart" eyebrow="Your selection">
      <CartPage />
    </V2CustomerShell>
  );
}

export function V2CheckoutPage() {
  return (
    <V2CustomerShell title="Checkout" eyebrow="Cart → details → confirmation">
      <CheckoutPage />
    </V2CustomerShell>
  );
}

export function V2WishlistPage() {
  return (
    <V2CustomerShell title="Saved" eyebrow="Saved pieces">
      <WishlistPage />
    </V2CustomerShell>
  );
}

export function V2AccountPage(props: ComponentProps<typeof AccountPage>) {
  return (
    <V2CustomerShell title="Account" eyebrow="Your CREWWW">
      <AccountPage {...props} />
    </V2CustomerShell>
  );
}

export function V2AuthPage({
  mode,
}: {
  mode: "login" | "register" | "forgot";
}) {
  return (
    <V2CustomerShell
      title={
        mode === "register"
          ? "Create account"
          : mode === "forgot"
            ? "Reset password"
            : "Sign in"
      }
      eyebrow="Your CREWWW"
    >
      <AuthPage mode={mode} />
    </V2CustomerShell>
  );
}

export function V2OAuthCallbackPage() {
  return (
    <V2CustomerShell title="Signing in">
      <OAuthCallbackPage />
    </V2CustomerShell>
  );
}

export function V2OrderConfirmationPage() {
  return (
    <V2CustomerShell title="Order confirmation">
      <OrderConfirmationPage />
    </V2CustomerShell>
  );
}
