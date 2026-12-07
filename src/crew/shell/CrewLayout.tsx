import { Suspense, useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import { apiAuthService } from "../../services/apiAuthService";
import { apiCommerceService } from "../../services/apiCommerceService";
import { startHeartbeat, trackEvent } from "../../lib/insights";
import { useCommerceStore } from "../../state/commerceStore";
import { useUiStore } from "../../state/uiStore";
import { useCrewUi } from "../state/ui";
import { CartDrawer } from "./CartDrawer";
import { Footer } from "./Footer";
import { Header } from "./Header";
import "../crew.css";

function Toast() {
  const notice = useUiStore((state) => state.notice);
  const clear = useUiStore((state) => state.clearNotice);
  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(clear, 4200);
    return () => window.clearTimeout(id);
  }, [notice, clear]);
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {notice && (
        <div className="toast">
          <span>{notice}</span>
          <button type="button" className="link" onClick={clear}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

/** Restores the server cart, session and wishlist once per visit (API mode). */
function useSessionBootstrap() {
  useEffect(() => {
    if (!API_MODE) return undefined;
    let alive = true;
    const onApiError = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail
        ?.message;
      useUiStore
        .getState()
        .showNotice(message || "The store could not be reached.");
    };
    window.addEventListener("crewww:api-error", onApiError);
    void (async () => {
      try {
        const lines = await apiCommerceService.getCart();
        if (alive) useCommerceStore.getState().setRemoteCart(lines);
      } catch {
        /* pages surface connectivity problems where they matter */
      }
      const user = await apiAuthService.currentUser().catch(() => null);
      if (alive && user) {
        try {
          useCommerceStore
            .getState()
            .setRemoteWishlist(await apiCommerceService.getWishlist());
        } catch {
          /* the server stays authoritative */
        }
      }
    })();
    return () => {
      alive = false;
      window.removeEventListener("crewww:api-error", onApiError);
    };
  }, []);
}

export function PageFallback() {
  return (
    <div className="page-loading" role="status">
      <span className="visually-hidden">Loading</span>
    </div>
  );
}

export function CrewLayout() {
  const location = useLocation();
  const main = useRef<HTMLElement | null>(null);
  const previous = useRef<string | null>(null);
  const closeCart = useCrewUi((state) => state.closeCart);
  const setMenu = useCrewUi((state) => state.setMenu);
  useSessionBootstrap();

  // Owner-console analytics, unchanged from the previous storefront: one
  // page_view per path and a visible-tab heartbeat (API mode only).
  useEffect(() => startHeartbeat(), []);
  useEffect(() => {
    trackEvent("page_view", { destination: location.pathname });
  }, [location.pathname]);

  useEffect(() => {
    const last = previous.current;
    previous.current = location.pathname;
    closeCart();
    setMenu(false);
    if (last === null || last === location.pathname) return;
    window.scrollTo({ top: 0, behavior: "auto" });
    main.current?.focus({ preventScroll: true });
  }, [location.pathname, closeCart, setMenu]);

  const home = location.pathname === "/";
  return (
    <div className={`crew${home ? " crew--home" : ""}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header overlay={home} />
      <main id="main" ref={main} tabIndex={-1}>
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <Toast />
    </div>
  );
}
