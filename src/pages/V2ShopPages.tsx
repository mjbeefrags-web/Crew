import { CatalogPage } from "../features/catalog/CatalogPage";
import { catalogRoutes } from "../data/mock/storefront";
import { DropsIndexPage } from "./DropsPage";
import { PsychedelicDropPage } from "./PsychedelicDropPage";
import { V2Room } from "../components/V2Room";
import { V2CustomerShell } from "./V2CustomerPages";
import { V2StorefrontPage } from "./V2StorefrontPage";
import { Link } from "react-router-dom";
import type { CSSProperties } from "react";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";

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
    <V2CustomerShell
      title="New arrivals"
      eyebrow="CREWWW v2 / new arrivals"
      atmosphere="arrivals"
    >
      <CatalogPage route={newArrivalsRoute} />
    </V2CustomerShell>
  );
}

export function V2DropsPage() {
  return (
    <V2CustomerShell
      title="Drops"
      eyebrow="CREWWW v2 / drops"
      atmosphere="drops"
    >
      <DropsIndexPage />
    </V2CustomerShell>
  );
}

/** Psychedelic Minds drop, enhanced inside v2. */
export function V2PsychedelicPage() {
  return (
    <V2CustomerShell
      title="Psychedelic Minds"
      eyebrow="CREWWW v2 / drop"
      atmosphere="drop"
    >
      <div className="v2-psychedelic-renewed">
        <PsychedelicDropPage />
      </div>
    </V2CustomerShell>
  );
}

/** The immersive room inside v2; not a jump back to v1. */
export function V2ShowroomPage() {
  return (
    <V2CustomerShell
      title="Room / showroom"
      eyebrow="CREWWW v2 / room"
      atmosphere="room"
    >
      <section className="v2-showroom" aria-labelledby="v2-showroom-title">
        <div className="v2-showroom-light" aria-hidden="true">
          <V2Room />
        </div>
        <div className="v2-showroom-copy">
          <p className="v2-eyebrow">Room 01 / the threshold</p>
          <h1 id="v2-showroom-title">
            Step inside <em>the room.</em>
          </h1>
          <p>
            Five worlds, one garment at a time. The room changes light, palette
            and sound with every piece. Same stock, same prices, same cash on
            delivery - a slower way to choose one.
          </p>
          <Link
            className="v2-btn v2-btn--solid"
            to="/v2/drops/psychedelic-minds?entered=1"
          >
            Enter the full room <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <ul className="v2-showroom-worlds">
          {psychedelicPieces.map((piece, index) => (
            <li
              key={piece.id}
              style={{ "--accent": piece.accent } as CSSProperties}
            >
              <Link
                to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
              >
                <img
                  src={psychedelicThumb(piece.artwork)}
                  alt={`${piece.name} back print`}
                  width={420}
                  height={560}
                  loading="lazy"
                  decoding="async"
                />
                <span>0{index + 1}</span>
                <strong>{piece.name}</strong>
                <em>
                  {piece.world.glyph} {piece.world.name}
                </em>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </V2CustomerShell>
  );
}

/** v2 home alias kept for shells that want an explicit page. */
export function V2HomePage() {
  return <V2StorefrontPage />;
}
