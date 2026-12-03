import { useRef } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router-dom";
import { useScrollReveal } from "../lib/useScrollReveal";
import { V2SolarSystem } from "../components/V2SolarSystem";
import { V2Nav } from "../components/V2Nav";
import { SacredSigil } from "../components/SacredSigil";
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
 * invented COD/delivery wording. No v1 styling removed from v1 â€” only the v2
 * pages are re-skinned.
 *
 * COD/policy wording intentionally left to the existing copy + policies; this
 * file does not invent COD fees, delivery estimates, returns, or shipping.
 */
export function V2CustomerShell({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  // The wrapped v1 pages carry `[data-reveal]` sections, which start at
  // opacity 0 until `.is-visible` is added. SiteLayout is not used here, so the
  // v2 shell has to run the reveal observer itself or the page paints blank.
  const mainRef = useRef<HTMLElement | null>(null);
  useScrollReveal(mainRef);

  return (
    <div className="v2 v2-commerce">
      <a className="v2-skip" href="#v2-customer-main">
        Skip to content
      </a>
      <div className="v2-room-layer v2-room-layer--soft" aria-hidden="true">
        <SacredSigil variant="iris" />
        <V2SolarSystem />
      </div>
      <header className="v2-header">
        <Link to="/" className="v2-wordmark" aria-label="CREWWW Ar home">
          CREWWW<sup>Ar</sup>
        </Link>
        <V2Nav label="Storefront v2" />
        <div className="v2-header-actions">
          <Link to="/search" aria-label="Search">
            ⌕
          </Link>
          <Link to="/account" aria-label="Your account">
            ACCOUNT
          </Link>
          <Link to="/cart" aria-label="Cart">
            CART
          </Link>
        </div>
      </header>
      <main id="v2-customer-main" className="v2-commerce-main" ref={mainRef}>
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
    <V2CustomerShell
      title="Checkout"
      eyebrow="Cart â†’ details â†’ confirmation"
    >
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
