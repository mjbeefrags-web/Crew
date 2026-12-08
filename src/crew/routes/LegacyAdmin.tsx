import { lazy, useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import { RequireAdmin } from "../../app/RequireAdmin";
import { SiteLayout } from "../../app/SiteLayout";
// The owner console still runs on the previous design system. Its styles load
// only with this chunk, so they never reach the public storefront.
import "../../styles/index.css";
import "../../styles/experience.css";
import "../../styles/command-palette.css";
import "../../styles/performance.css";
import "../../styles/graphics.css";

const AdminDashboardPage = lazy(() =>
  import("../../pages/AdminDashboardPage").then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const AdminSystemPage = lazy(() =>
  import("../../pages/AdminSystemPage").then((m) => ({
    default: m.AdminSystemPage,
  })),
);

/**
 * /admin and /admin/system inside the legacy shell. Leaving the console reloads
 * the page once so the legacy stylesheet doesn't follow the owner back into
 * the storefront.
 */
export default function LegacyAdmin() {
  useEffect(
    () => () => {
      if (!window.location.pathname.startsWith("/admin"))
        window.location.reload();
    },
    [],
  );
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route element={<RequireAdmin />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="system" element={<AdminSystemPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
