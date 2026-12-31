// First: it declares the order of the style layers. A stylesheet that loads
// before it would drop its whole layer to the bottom of the cascade.
import "../crew/crew.css";
import { lazy } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import { HomePage } from "../crew/pages/Home";
import { CrewLayout } from "../crew/shell/CrewLayout";
import { canonicalFor, pieceLink, withSearch } from "../crew/routes/legacy";

/*
 * CREW 2.0 routes. Home ships in the entry chunk (it is the prerendered front
 * door and the LCP page); every other page is its own lazy chunk. Every
 * address the earlier storefronts published redirects here, see
 * crew/routes/legacy.ts.
 */

const ShopPage = lazy(() =>
  import("../crew/pages/Shop").then((m) => ({ default: m.ShopPage })),
);
const ProductPage = lazy(() =>
  import("../crew/pages/Product").then((m) => ({ default: m.ProductPage })),
);
const LooksPage = lazy(() =>
  import("../crew/pages/Looks").then((m) => ({ default: m.LooksPage })),
);

const commerce = <T,>(
  pick: (m: typeof import("../crew/pages/Commerce")) => T,
) => import("../crew/pages/Commerce").then((m) => ({ default: pick(m) }));
const CartPage = lazy(() => commerce((m) => m.CartPage));
const CheckoutPage = lazy(() => commerce((m) => m.CheckoutPage));
const OrderPage = lazy(() => commerce((m) => m.OrderPage));
const FindOrderPage = lazy(() => commerce((m) => m.FindOrderPage));

const account = <T,>(pick: (m: typeof import("../crew/pages/Account")) => T) =>
  import("../crew/pages/Account").then((m) => ({ default: pick(m) }));
const AccountPage = lazy(() => account((m) => m.AccountPage));
const AuthPage = lazy(() => account((m) => m.AuthPage));
const OAuthCallbackPage = lazy(() => account((m) => m.OAuthCallbackPage));
const ResetPasswordPage = lazy(() => account((m) => m.ResetPasswordPage));

const content = <T,>(pick: (m: typeof import("../crew/pages/Content")) => T) =>
  import("../crew/pages/Content").then((m) => ({ default: pick(m) }));
const AboutPage = lazy(() =>
  import("../crew/pages/About").then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazy(() =>
  import("../crew/pages/Contact").then((m) => ({ default: m.ContactPage })),
);
const PolicyPage = lazy(() => content((m) => m.PolicyPage));

const UnsubscribePage = lazy(() => content((m) => m.UnsubscribePage));
const NotFoundPage = lazy(() => content((m) => m.NotFoundPage));

const AdminConsole = lazy(() => import("../crew/admin/AdminConsole"));

/** Unknown path: redirect if an older storefront published it, else 404. */
function Fallthrough() {
  const location = useLocation();
  const piece = pieceLink(location.pathname, location.search);
  if (piece) return <Navigate to={piece} replace />;
  const target = canonicalFor(location.pathname);
  if (target)
    return (
      <Navigate
        to={withSearch(target, location.search, location.hash)}
        replace
      />
    );
  return <NotFoundPage />;
}

/** Old drop links were once redirected to /shop with their piece in the query. */
function Shop() {
  const { pathname, search } = useLocation();
  const piece = pieceLink(pathname, search);
  return piece ? <Navigate to={piece} replace /> : <ShopPage />;
}

/** Old order-detail paths keep their id. */
function AccountOrder() {
  const { orderId = "" } = useParams();
  return orderId ? (
    <AccountPage section="order" />
  ) : (
    <Navigate to="/account/orders" replace />
  );
}

export function App() {
  return (
    <Routes>
      <Route path="admin/*" element={<AdminConsole />} />
      <Route element={<CrewLayout />}>
        <Route index element={<HomePage />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:slug" element={<ProductPage />} />
        <Route path="looks" element={<LooksPage />} />
        <Route path="looks/:slug" element={<LooksPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="checkout" element={<CheckoutPage />} />
        <Route path="order/:orderId" element={<OrderPage />} />
        <Route path="find-order" element={<FindOrderPage />} />
        <Route path="unsubscribe" element={<UnsubscribePage />} />
        <Route path="saved" element={<AccountPage section="saved" />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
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
        <Route path="account/orders/:orderId" element={<AccountOrder />} />
        <Route path="delivery" element={<PolicyPage kind="delivery" />} />
        <Route path="returns" element={<PolicyPage kind="returns" />} />
        <Route path="privacy" element={<PolicyPage kind="privacy" />} />
        <Route path="terms" element={<PolicyPage kind="terms" />} />
        <Route path="*" element={<Fallthrough />} />
      </Route>
    </Routes>
  );
}
