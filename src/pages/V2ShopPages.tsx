import { CatalogPage } from "../features/catalog/CatalogPage";
import { catalogRoutes } from "../data/mock/storefront";
import { DropsIndexPage } from "./DropsPage";
import { PsychedelicDropPage } from "./PsychedelicDropPage";
import { V2SolarSystem } from "../components/V2SolarSystem";
import { V2Room } from "../components/V2Room";
import { V2CustomerShell } from "./V2CustomerPages";
import { V2StorefrontPage } from "./V2StorefrontPage";

/**
 * Storefront v2 shop/drop/room pages.
 *
 * Recreated v2 pages using the existing, working v1 building blocks enhanced
 * inside a calm v2 shell. No faked reviews/scarcity/delivery/COD. No changed
 * product truth. (Full re-linking of inner v1 links to /v2 routes is a
 * follow-up; pages are not silently dead.)
 */

const newArrivalsRoute = catalogRoutes.find(
  (route) => route.path === "/new-arrivals",
)!;

/**
 * SHOP in the v2 nav is the storefront itself, not a second catalogue page.
 * The home page already carries the whole shop (`#shop` grid, sizes, add to
 * bag, filters), so pointing `/v2/shop` at it keeps one page, one nav and one
 * set of styles instead of dropping shoppers onto a different-looking page.
 */
export function V2ShopPage() {
  return <V2StorefrontPage />;
}

export function V2NewArrivalsPage() {
  return (
    <V2CustomerShell title="New arrivals" eyebrow="CREWWW v2 / new arrivals">
      <CatalogPage route={newArrivalsRoute} />
    </V2CustomerShell>
  );
}

export function V2DropsPage() {
  return (
    <V2CustomerShell title="Drops" eyebrow="CREWWW v2 / drops">
      <DropsIndexPage />
    </V2CustomerShell>
  );
}

/** Psychedelic Minds drop, enhanced inside v2. */
export function V2PsychedelicPage() {
  return (
    <V2CustomerShell title="Psychedelic Minds" eyebrow="CREWWW v2 / drop">
      <div className="v2-psychedelic-renewed">
        <V2SolarSystem />
        <PsychedelicDropPage />
      </div>
    </V2CustomerShell>
  );
}

/** The immersive room inside v2; not a jump back to v1. */
export function V2ShowroomPage() {
  return (
    <V2CustomerShell title="Room / showroom" eyebrow="CREWWW v2 / room">
      <div className="v2-room-page">
        <V2Room />
      </div>
    </V2CustomerShell>
  );
}

/** v2 home alias kept for shells that want an explicit page. */
export function V2HomePage() {
  return <V2StorefrontPage />;
}
