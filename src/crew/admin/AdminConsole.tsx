import { lazy, useEffect, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import { isAdminRole } from "../../lib/isAdmin";
import { apiAuthService } from "../../services/apiAuthService";
import { useAuthStore } from "../../state/authStore";
import { useCan } from "./data";
import { Empty, Loading, PageHead } from "./kit";
import { placeAt, opens } from "./nav";
import { Shell } from "./Shell";
import "./admin.css";

const Command = lazy(() => import("./pages/Command"));
const Orders = lazy(() => import("./pages/Orders"));
const Shipping = lazy(() => import("./pages/Shipping"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Products = lazy(() => import("./pages/Products"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Storefront = lazy(() => import("./pages/Storefront"));
const Customers = lazy(() => import("./pages/Customers"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Settings = lazy(() => import("./pages/Settings"));

/** The shop's frame restores the session; the console stands alone, so it
 *  does it too. */
function useSession() {
  const initialized = useAuthStore((state) => state.initialized);
  const setInitialized = useAuthStore((state) => state.setInitialized);
  useEffect(() => {
    if (!API_MODE || initialized) return;
    let alive = true;
    apiAuthService
      .currentUser()
      .catch(() => null)
      .finally(() => {
        if (alive) setInitialized();
      });
    return () => {
      alive = false;
    };
  }, [initialized, setInitialized]);
  return !API_MODE || initialized;
}

/** Decides what to draw. The API decides what is allowed. */
function Gate({ children }: { children: ReactNode }) {
  const ready = useSession();
  const user = useAuthStore((state) => state.user);
  const { pathname, search } = useLocation();
  if (!ready)
    return (
      <div className="oc-door">
        <Loading rows={3} label="Restoring your session" />
      </div>
    );
  if (API_MODE && !user)
    return (
      <Navigate to="/login" state={{ from: `${pathname}${search}` }} replace />
    );
  if (API_MODE && !isAdminRole(user?.role))
    return (
      <main className="oc-door">
        <h1>This room is for the crew</h1>
        <p>
          The owner console opens for accounts that run the store. Yours is a
          customer account.
        </p>
        <Link className="oc-btn oc-btn--go" to="/">
          Back to the shop
        </Link>
      </main>
    );
  return <>{children}</>;
}

/** A page this role can't open says so, instead of failing request by request. */
function Room({ children }: { children: ReactNode }) {
  const can = useCan();
  const { pathname } = useLocation();
  const place = placeAt(pathname);
  if (!place || opens(place, can)) return <>{children}</>;
  return (
    <>
      <PageHead title={place.name} />
      <Empty title="Your role doesn’t include this page">
        An owner can change your role under Settings, Team.
      </Empty>
    </>
  );
}

/** /admin/*: the owner console. */
export default function AdminConsole() {
  return (
    <Gate>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Command />} />
          {(
            [
              ["orders", <Orders />],
              ["shipping", <Shipping />],
              ["inbox", <Inbox />],
              ["products", <Products />],
              ["inventory", <Inventory />],
              ["storefront", <Storefront />],
              ["customers", <Customers />],
              ["analytics/:tab?", <Analytics />],
              ["settings/:tab?", <Settings />],
            ] as const
          ).map(([path, page]) => (
            <Route key={path} path={path} element={<Room>{page}</Room>} />
          ))}
          {/* Where the old console's pages went. */}
          <Route
            path="audience"
            element={<Navigate to="/admin/analytics/demand" replace />}
          />
          <Route
            path="growth"
            element={<Navigate to="/admin/analytics/model" replace />}
          />
          <Route
            path="system"
            element={<Navigate to="/admin/settings/system" replace />}
          />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </Gate>
  );
}
