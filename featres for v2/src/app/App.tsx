import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { catalogRoutes } from "../data/mock/storefront";
import { DesignSystemPage } from "../pages/DesignSystemPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { RequireAdmin } from "./RequireAdmin";
import { SiteLayout } from "./SiteLayout";
import { ExperienceLayer } from "../components/ExperienceLayer";

// The home experience is heavy (world + editorial sections). Keep it out of
// the entry chunk so a direct visit to /shop or a product never downloads it.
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
const CartPage = lazy(() => commerce((module) => module.CartPage));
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
const PsychedelicDropPage = lazy(() =>
  import("../pages/PsychedelicDropPage").then((module) => ({
    default: module.PsychedelicDropPage,
  })),
);

// Storefront v2 — the commerce-first edition. Its own header, its own art
// direction, and CSS-only decoration: no WebGL, no per-frame filters.
const V2StorefrontPage = lazy(() =>
  import("../pages/V2StorefrontPage").then((module) => ({
    default: module.V2StorefrontPage,
  })),
);

export function App() {
  const location = useLocation();
  // Docker preview can override the root route via VITE_INITIAL_ROUTE.
  // Tests expect the showroom at `/`; only the Docker preview redirects there.
  const initialRoute = import.meta.env.VITE_INITIAL_ROUTE?.trim();
  // `/` is the real showroom, not a redirect target. Only a different path
  // (e.g. a drop preview) should override the index route.
  // The showroom is always the home page — even if a stale deployment variable
  // still points at a drop. Drops are reachable from the nav, not via `/`.
  const showInitialRoute =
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
      <Routes>
        <Route
          path="v2"
          element={
            <Suspense
              fallback={
                <div className="catalog-skeleton" role="status">
                  OPENING CREWWW V2…
                </div>
              }
            >
              <V2StorefrontPage />
            </Suspense>
          }
        />
        <Route element={<SiteLayout />}>
          <Route
            index
            element={
              showInitialRoute ? (
                <Navigate to={initialRoute} replace />
              ) : (
                <ShowroomPage />
              )
            }
          />
          {catalogRoutes.map((route) => (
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
            element={<PsychedelicDropPage />}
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
          <Route path="policies/terms" element={<PolicyPage kind="terms" />} />
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route
            path="order-confirmation/:orderId"
            element={<OrderConfirmationPage />}
          />
          <Route path="login" element={<AuthPage mode="login" />} />
          <Route path="register" element={<AuthPage mode="register" />} />
          <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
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
    </>
  );
}
