import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { catalogRoutes } from "../data/mock/storefront";
import { DesignSystemPage } from "../pages/DesignSystemPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { RequireAdmin } from "./RequireAdmin";
import { SiteLayout } from "./SiteLayout";
import { ExperienceLayer } from "../components/ExperienceLayer";
// The storefront owns `/`, so it loads with the entry chunk: a lazy chunk would
// leave the front door empty (and its skip link un-focusable) until a second
// request resolved. Every other route — v1 and v2 alike — stays code-split:
// the v2 shop/customer/content page modules download only when a shop,
// account or content route is actually visited, not on the front door.
import { V2RouteTransition } from "../components/V2RouteTransition";
import { V2StorefrontPage } from "../pages/V2StorefrontPage";
import { WorldTransitionOverlay } from "../lib/worldTransition";

// The home experience is heavy (world + editorial sections). Keep it out of
// the entry chunk so a direct visit to /shop or a product never downloads it.
// The v2 page modules get the same treatment: one chunk per source module,
// fetched only when a matching route first renders (the Suspense boundary
// around <Routes> below shows the skeleton; the streaming prerenderer waits
// for these chunks before capturing HTML, entry-ssr onAllReady).
const V2ShopPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2ShopPage,
  })),
);
const V2NewArrivalsPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2NewArrivalsPage,
  })),
);
const V2ProductPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2ProductPage,
  })),
);
const V2SearchPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2SearchPage,
  })),
);
const V2DropsPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2DropsPage,
  })),
);
const V2EventHorizonPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2EventHorizonPage,
  })),
);
const V2PsychedelicPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2PsychedelicPage,
  })),
);
const V2ShowroomPage = lazy(() =>
  import("../pages/V2ShopPages").then((module) => ({
    default: module.V2ShowroomPage,
  })),
);
const V2CartPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2CartPage,
  })),
);
const V2CheckoutPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2CheckoutPage,
  })),
);
const V2WishlistPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2WishlistPage,
  })),
);
const V2AccountPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2AccountPage,
  })),
);
const V2AuthPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2AuthPage,
  })),
);
const V2OAuthCallbackPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2OAuthCallbackPage,
  })),
);
const V2OrderConfirmationPage = lazy(() =>
  import("../pages/V2CustomerPages").then((module) => ({
    default: module.V2OrderConfirmationPage,
  })),
);
const V2AboutPage = lazy(() =>
  import("../pages/V2ContentPages").then((module) => ({
    default: module.V2AboutPage,
  })),
);
const V2ContactPage = lazy(() =>
  import("../pages/V2ContentPages").then((module) => ({
    default: module.V2ContactPage,
  })),
);
const V2PolicyPage = lazy(() =>
  import("../pages/V2ContentPages").then((module) => ({
    default: module.V2PolicyPage,
  })),
);
const CatalogPage = lazy(() =>
  import("../features/catalog/CatalogPage").then((module) => ({
    default: module.CatalogPage,
  })),
);
const ProductPage = lazy(() =>
  import("../features/catalog/ProductPage").then((module) => ({
    default: module.ProductPage,
  })),
);
const ShowroomPage = lazy(() =>
  import("../pages/ShowroomPage").then((module) => ({
    default: module.ShowroomPage,
  })),
);
const DropPage = lazy(() =>
  import("../pages/DropsPage").then((module) => ({ default: module.DropPage })),
);
const DropsIndexPage = lazy(() =>
  import("../pages/DropsPage").then((module) => ({
    default: module.DropsIndexPage,
  })),
);
const AdminDashboardPage = lazy(() =>
  import("../pages/AdminDashboardPage").then((module) => ({
    default: module.AdminDashboardPage,
  })),
);

// Secondary journeys are code-split so the first storefront paint stays light.
const commerce = <T,>(
  load: (module: typeof import("../pages/CommercePages")) => T,
) =>
  import("../pages/CommercePages").then((module) => ({
    default: load(module),
  }));
const content = <T,>(
  load: (module: typeof import("../pages/ContentPages")) => T,
) =>
  import("../pages/ContentPages").then((module) => ({ default: load(module) }));
const AccountPage = lazy(() => commerce((module) => module.AccountPage));
const AuthPage = lazy(() => commerce((module) => module.AuthPage));
const OAuthCallbackPage = lazy(() =>
  commerce((module) => module.OAuthCallbackPage),
);

const CheckoutPage = lazy(() => commerce((module) => module.CheckoutPage));
const OrderConfirmationPage = lazy(() =>
  commerce((module) => module.OrderConfirmationPage),
);
const WishlistPage = lazy(() => commerce((module) => module.WishlistPage));
const AboutPage = lazy(() => content((module) => module.AboutPage));
const ContactPage = lazy(() => content((module) => module.ContactPage));
const FAQPage = lazy(() => content((module) => module.FAQPage));
const PolicyPage = lazy(() => content((module) => module.PolicyPage));
const StoreFinderPage = lazy(() => content((module) => module.StoreFinderPage));
const SupportPage = lazy(() => content((module) => module.SupportPage));
const AdminSystemPage = lazy(() =>
  import("../pages/AdminSystemPage").then((module) => ({
    default: module.AdminSystemPage,
  })),
);
const SearchPage = lazy(() =>
  import("../features/catalog/SearchPage").then((module) => ({
    default: module.SearchPage,
  })),
);
// Psychedelic room is v2; see V2PsychedelicPage.

// Storefront v2 — the commerce-first edition. Its own header, its own art
// direction, and CSS-only decoration: no WebGL, no per-frame filters.

export function App() {
  const location = useLocation();
  // Docker preview can override the root route via VITE_INITIAL_ROUTE.
  // The v2 storefront is the front door at `/`; only a Docker preview with an
  // explicit drop path redirects away from it.
  const initialRoute = import.meta.env.VITE_INITIAL_ROUTE?.trim();
  // Only a different path (e.g. a drop preview) should override the index
  // route. A stale deployment variable that still points at `/` or a drop does
  // not replace the storefront; drops are reachable from the nav.
  const showInitialRoute = false; // v2 is always the front door.
  initialRoute &&
    initialRoute !== "/" &&
    !initialRoute.startsWith("/drops") &&
    location.pathname === "/" &&
    !import.meta.env.VITEST;
  // The shell stays mounted while lazy page chunks load; SiteLayout owns the
  // Suspense boundary around <Outlet /> so the header and skip link never
  // disappear during navigation.
  return (
    <>
      <ExperienceLayer />
      <V2RouteTransition />
      {/* One iris for every doorway: v1 and v2 share the absorption. */}
      <WorldTransitionOverlay />
      <Suspense
        fallback={
          <div className="catalog-skeleton" role="status">
            OPENING THE EDIT…
          </div>
        }
      >
        <Routes>
          {/* The storefront is the front door. `/v2` stays as a redirect so
            links from the first build of the edition keep working. */}
          <Route path="v2" element={<Navigate to="/" replace />} />
          {/* v2 shop/drop/room pages; not a jump back to v1. SHOP keeps both
            addresses so old bookmarks and the shared header agree. */}
          <Route path="shop" element={<V2ShopPage />} />
          <Route path="v2/shop" element={<V2ShopPage />} />
          <Route path="v2/products/:slug" element={<V2ProductPage />} />
          <Route path="v2/search" element={<V2SearchPage />} />
          <Route path="v2/new-arrivals" element={<V2NewArrivalsPage />} />
          <Route path="v2/drops" element={<V2DropsPage />} />
          <Route path="v2/event-horizon" element={<V2EventHorizonPage />} />
          <Route path="v2/about" element={<V2AboutPage />} />
          <Route path="v2/contact" element={<V2ContactPage />} />
          <Route
            path="v2/shipping"
            element={<V2PolicyPage kind="shipping" />}
          />
          <Route path="v2/returns" element={<V2PolicyPage kind="returns" />} />
          <Route
            path="v2/drops/psychedelic-minds"
            element={<V2PsychedelicPage />}
          />
          <Route path="v2/room" element={<V2ShowroomPage />} />
          <Route path="v2/showroom" element={<V2ShowroomPage />} />
          {/* v2 customer pages; reused commerce, v2 shell, not v1. */}
          <Route path="v2/cart" element={<V2CartPage />} />
          <Route path="v2/checkout" element={<V2CheckoutPage />} />
          <Route path="v2/wishlist" element={<V2WishlistPage />} />
          <Route path="v2/account" element={<V2AccountPage />} />
          <Route
            path="v2/account/profile"
            element={<V2AccountPage section="profile" />}
          />
          <Route
            path="v2/account/addresses"
            element={<V2AccountPage section="addresses" />}
          />
          <Route
            path="v2/account/orders"
            element={<V2AccountPage section="orders" />}
          />
          <Route
            path="v2/account/orders/:orderId"
            element={<V2AccountPage section="order-detail" />}
          />
          <Route path="v2/login" element={<V2AuthPage mode="login" />} />
          <Route path="v2/register" element={<V2AuthPage mode="register" />} />
          <Route
            path="v2/forgot-password"
            element={<V2AuthPage mode="forgot" />}
          />
          <Route path="v2/auth/callback" element={<V2OAuthCallbackPage />} />
          <Route
            path="v2/order-confirmation/:orderId"
            element={<V2OrderConfirmationPage />}
          />
          <Route
            index
            element={
              showInitialRoute ? (
                <Navigate to={initialRoute} replace />
              ) : (
                <V2StorefrontPage />
              )
            }
          />
          <Route element={<SiteLayout />}>
            {/* The v1 showroom keeps its own route: it still carries the
              scroll journey, the 3D inspection studio and the archive rails. */}
            <Route path="showroom" element={<ShowroomPage />} />
            {/* `/shop` belongs to v2 now; the catalogue still serves the
              remaining v1 collection routes. */}
            {catalogRoutes
              .filter((route) => route.path !== "/shop")
              .map((route) => (
                <Route
                  key={route.path}
                  path={route.path.slice(1)}
                  element={<CatalogPage route={route} />}
                />
              ))}
            <Route path="search" element={<SearchPage />} />
            <Route path="products/:slug" element={<ProductPage />} />
            <Route path="drops" element={<DropsIndexPage />} />
            <Route
              path="drops/psychedelic-minds"
              element={<Navigate to="/v2/drops/psychedelic-minds" replace />}
            />
            <Route path="drops/:slug" element={<DropPage />} />
            <Route path="about" element={<AboutPage />} />
            <Route path="find-stores" element={<StoreFinderPage />} />
            <Route
              path="find-stores/:storeSlug"
              element={<StoreFinderPage detail />}
            />
            <Route path="contact" element={<ContactPage />} />
            <Route path="support" element={<SupportPage />} />
            <Route path="faq" element={<FAQPage />} />
            <Route path="shipping" element={<PolicyPage kind="shipping" />} />
            <Route path="returns" element={<PolicyPage kind="returns" />} />
            <Route
              path="policies/privacy"
              element={<PolicyPage kind="privacy" />}
            />
            <Route
              path="policies/terms"
              element={<PolicyPage kind="terms" />}
            />
            <Route path="wishlist" element={<WishlistPage />} />
            <Route path="cart" element={<Navigate to="/v2/cart" replace />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route
              path="order-confirmation/:orderId"
              element={<OrderConfirmationPage />}
            />
            <Route path="login" element={<AuthPage mode="login" />} />
            <Route path="register" element={<AuthPage mode="register" />} />
            <Route
              path="forgot-password"
              element={<AuthPage mode="forgot" />}
            />
            <Route path="auth/callback" element={<OAuthCallbackPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route
              path="account/profile"
              element={<AccountPage section="profile" />}
            />
            <Route
              path="account/addresses"
              element={<AccountPage section="addresses" />}
            />
            <Route
              path="account/orders"
              element={<AccountPage section="orders" />}
            />
            <Route
              path="account/orders/:orderId"
              element={<AccountPage section="order-detail" />}
            />
            <Route element={<RequireAdmin />}>
              <Route path="admin" element={<AdminDashboardPage />} />
              <Route path="admin/system" element={<AdminSystemPage />} />
            </Route>
            <Route path="concept" element={<Navigate to="/about" replace />} />
            <Route path="design-system" element={<DesignSystemPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
