import { lazy, Suspense, useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import { apiAuthService } from "../../services/apiAuthService";
import { apiCommerceService } from "../../services/apiCommerceService";
import { startHeartbeat, trackEvent } from "../../lib/insights";
import { useCommerceStore } from "../../state/commerceStore";
import { useUiStore } from "../../state/uiStore";
import { useCrewUi } from "../state/ui";
import { useAuthStore } from "../../state/authStore";
import { restorePreviewSession } from "../lib/previewSession";
import { useScrollReveal } from "../lib/reveal";
import { CartDrawer } from "./CartDrawer";
import { Footer } from "./Footer";
import { loadGuide } from "./guideReady";
import { Header } from "./Header";
import { HoleRide } from "./HoleRide";
import { NextStop } from "./NextStop";
import { PageCurtain } from "./PageCurtain";
import { OrbitLoader } from "../ui/OrbitLoader";
import { QuietSky } from "../ui/QuietSky";
import { useBackup } from "../../services/backupCatalog";
import { ErrorBoundary } from "./ErrorBoundary";

const Guide = lazy(() => loadGuide().then((m) => ({ default: m.Guide })));

/** The hole's map of the site (shell/Guide.tsx), loaded when it is wanted. */
function GuideDialog() {
  const open = useCrewUi((state) => state.guideOpen);
  if (!open) return null;
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>
        <Guide />
      </Suspense>
    </ErrorBoundary>
  );
}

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
  const setInitialized = useAuthStore((state) => state.setInitialized);
  useEffect(() => {
    if (!API_MODE) {
      restorePreviewSession();
      return undefined;
    }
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
      try {
        const user = await apiAuthService.currentUser();
        if (alive && user) {
          try {
            useCommerceStore
              .getState()
              .setRemoteWishlist(await apiCommerceService.getWishlist());
          } catch {
            /* the server stays authoritative */
          }
        }
      } finally {
        if (alive) setInitialized();
      }
    })();
    return () => {
      alive = false;
      window.removeEventListener("crewww:api-error", onApiError);
    };
  }, [setInitialized]);
}

/** Pages with a sky of their own; every other page gets the still one. */
const SKIES = ["/", "/shop", "/about", "/contact"];

/** Long reads get a thin progress line under the header (where supported). */
const READING = ["/about", "/delivery", "/returns", "/privacy", "/terms"];

export function PageFallback() {
  return (
    <div className="page-loading" role="status">
      <OrbitLoader />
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
  const setGuide = useCrewUi((state) => state.setGuide);
  const setRide = useCrewUi((state) => state.setRide);
  useSessionBootstrap();
  useScrollReveal();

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
    setGuide(false);
    // Back, or a link out of a world: the ride ends with the page.
    if (last !== null && last !== location.pathname) setRide(null);
    if (last === null || last === location.pathname) return;
    // Stepping between looks changes the address but not the page.
    if (last.startsWith("/looks") && location.pathname.startsWith("/looks"))
      return;
    window.scrollTo({ top: 0, behavior: "auto" });
    main.current?.focus({ preventScroll: true });
  }, [location.pathname, closeCart, setMenu, setGuide, setRide]);

  const home = location.pathname === "/";
  const reading = READING.some((path) => location.pathname === path);
  return (
    <div className={`crew${home ? " crew--home" : ""}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header overlay={home} />
      <BackupNotice />
      {reading && <div className="read-progress" aria-hidden="true" />}
      <PageCurtain />
      <main id="main" ref={main} tabIndex={-1}>
        {!SKIES.includes(location.pathname) && <QuietSky />}
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <NextStop />
      <Footer />
      <CartDrawer />
      <GuideDialog />
      <HoleRide />
      <Toast />
    </div>
  );
}

/** Shown only while the shop is running on its backup copy. */
function BackupNotice() {
  const since = useBackup((state) => state.since);
  if (!since) return null;
  const saved = new Date(since).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <p className="backup-notice" role="status">
      The shop is having trouble right now. You can still look around: these are
      the pieces as of {saved}. Ordering is paused until we&rsquo;re back.
    </p>
  );
}
