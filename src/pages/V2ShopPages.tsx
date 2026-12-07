import { CatalogPage } from "../features/catalog/CatalogPage";
import { ProductPage } from "../features/catalog/ProductPage";
import { SearchPage } from "../features/catalog/SearchPage";
import { catalogRoutes } from "../data/mock/storefront";
import { DropsIndexPage } from "./DropsPage";
import { PsychedelicDropPage } from "./PsychedelicDropPage";
import { V2Room } from "../components/V2Room";
import { V2GeometryOrbits } from "../components/V2GeometryOrbits";
import { V2CustomerShell } from "./V2CustomerPages";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";
import { psychedelicProducts } from "../data/psychedelicProducts";
import { formatCurrency } from "../utils/formatCurrency";

/**
 * Storefront v2 shop/drop/room pages.
 *
 * Recreated v2 pages using the existing, working v1 commerce building blocks
 * enhanced inside a calm v2 shell. No faked reviews/scarcity/delivery/COD. No
 * changed product truth.
 */

const shopRoute = catalogRoutes.find((route) => route.path === "/shop")!;
const newArrivalsRoute = catalogRoutes.find(
  (route) => route.path === "/new-arrivals",
)!;

/**
 * SHOP is its own page again: a geometry-orbit hero, then the real catalogue
 * with shareable filters. It is not the home page and it is not the v1
 * artwork/eye campaign.
 */
export function V2ShopPage() {
  return (
    <V2CustomerShell title="" atmosphere={null} wide>
      <div className="v2-shop-page">
        <V2GeometryOrbits />
        <section className="v2-shop-hero" aria-labelledby="v2-shop-title">
          <div className="v2-shop-hero-copy" data-reveal>
            <p className="v2-eyebrow">{shopRoute.eyebrow}</p>
            <h1 id="v2-shop-title">
              The full <em>edit.</em>
            </h1>
            <p>{shopRoute.description}</p>
            <div className="v2-shop-hero-actions">
              <Link
                className="v2-btn v2-btn--solid"
                to="/v2/drops/psychedelic-minds?entered=1"
              >
                Enter the room <span aria-hidden="true">↗</span>
              </Link>
              <Link className="v2-btn v2-btn--ghost" to="/v2/drops">
                See the drops
              </Link>
            </div>
          </div>
          <p className="v2-shop-hero-index">CREWWW / SHOP</p>
        </section>
        <div className="v2-shop-catalog">
          <CatalogPage route={shopRoute} v2 showHero={false} />
        </div>
      </div>
    </V2CustomerShell>
  );
}

/** A product opened inside the v2 shell, not the old site chrome. */
export function V2ProductPage() {
  return (
    <V2CustomerShell title="" atmosphere="commerce" wide>
      <div className="v2-product-page">
        <ProductPage v2 />
      </div>
    </V2CustomerShell>
  );
}

/** Search stays inside v2, with v2 product destinations. */
export function V2SearchPage() {
  return (
    <V2CustomerShell
      title="Search"
      eyebrow="CREWWW v2 / search"
      atmosphere="commerce"
      wide
    >
      <div className="v2-search-page">
        <SearchPage v2 />
      </div>
    </V2CustomerShell>
  );
}

/**
 * The orbit stage: the five back prints plus the three new pack arts,
 * held around the live black-hole simulation inside a rotating 4D cage.
 *
 * The math is resonance, not decoration: two rings phase-locked 3:2
 * (inner 36s, outer 54s — the same integer-ratio discipline as the solar
 * systems), so every plate returns to its starting alignment every 108s
 * (the LCM). Inner plates are spaced 120°, outer 72°, offset by half a
 * step so inner plates pass through outer gaps at each sync moment.
 * Plates counter-rotate to stay upright and pause while hovered/focused.
 */
/**
 * NEW ARRIVALS is its own threshold, not SHOP with a filter: a short hero
 * over the arrivals sky, the real `newOnly` edit underneath, newest first
 * (set once on arrival so the choice stays shareable), and every piece can
 * open its world in the room. No invented dates, counts or scarcity — the
 * NEW tag, price, sizes and bag stay exactly as the catalogue lists them.
 */
export function V2NewArrivalsPage() {
  const [params, setParams] = useSearchParams();
  const sortSeeded = useRef(false);

  useEffect(() => {
    if (sortSeeded.current || params.has("sort")) return;
    sortSeeded.current = true;
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("sort", "newest");
        return next;
      },
      { replace: true },
    );
  }, [params, setParams]);

  return (
    <V2CustomerShell title="" atmosphere="arrivals" wide>
      <div className="v2-arrivals-page">
        <section className="v2-shop-hero" aria-labelledby="v2-arrivals-title">
          <div className="v2-shop-hero-copy" data-reveal>
            <p className="v2-eyebrow">{newArrivalsRoute.eyebrow}</p>
            <h1 id="v2-arrivals-title">
              Just <em>landed.</em>
            </h1>
            <p>{newArrivalsRoute.description}</p>
            <div className="v2-shop-hero-actions">
              <Link
                className="v2-btn v2-btn--solid"
                to="/v2/drops/psychedelic-minds?entered=1"
              >
                Enter the room <span aria-hidden="true">↗</span>
              </Link>
              <Link className="v2-btn v2-btn--ghost" to="/v2/drops">
                See the drops
              </Link>
            </div>
          </div>
          <p className="v2-shop-hero-index">CREWWW / NEW</p>
        </section>
        <div className="v2-arrivals-catalog">
          <CatalogPage
            route={newArrivalsRoute}
            v2
            showHero={false}
            openInRoom
          />
        </div>
      </div>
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
      <DropsIndexPage v2 />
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
        <div className="v2-showroom-copy" data-reveal>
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
        <ul className="v2-showroom-worlds" data-reveal>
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

/* ------------------------------------------------------------------ */
/* Event Horizon — vote your world                                     */
/* ------------------------------------------------------------------ */

const PACK_SLIDES = [
  {
    src: "/media/worlds/world-01-crew-stairwell.webp",
    alt: "Two figures on a brutalist stairwell under a lime orbit mark",
  },
  {
    src: "/media/worlds/universe-02-orbit-map.webp",
    alt: "Cream orbital rings and constellations on black",
  },
  {
    src: "/media/worlds/trip-02-endless-feed.webp",
    alt: "A figure surrounded by eyes inside a vortex tunnel",
  },
  {
    src: "/media/worlds/world-02-concrete-cathedral.webp",
    alt: "A lone figure in a concrete hall under an orbit mark",
  },
  {
    src: "/media/worlds/universe-01-star-desert.webp",
    alt: "A massive cream star over a black desert with orbital trails",
  },
] as const;

const PICK_STORAGE_KEY = "crew-event-horizon-pick";

/** Design-pack slideshow: crossfade, pause on hover/focus/interaction,
 *  still for reduced motion. Decorative content with real alt text. */
export function EventHorizonSlideshow({
  slides = PACK_SLIDES,
}: {
  slides?: readonly { src: string; alt: string }[];
}) {
  const [index, setIndex] = useState(0);
  const pausedRef = useRef(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
    ) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      if (!pausedRef.current) {
        setIndex((current) => (current + 1) % slides.length);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const step = (delta: number) => {
    pausedRef.current = true;
    setIndex((current) => (current + delta + slides.length) % slides.length);
  };

  return (
    <figure
      className="v2-event-slideshow"
      data-reveal
      role="group"
      aria-roledescription="carousel"
      aria-label="Worlds from the design pack"
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      onFocus={() => {
        pausedRef.current = true;
      }}
      onBlur={() => {
        pausedRef.current = false;
      }}
    >
      <div className="v2-event-slides">
        {slides.map((slide, slideIndex) => (
          <img
            key={slide.src}
            className={slideIndex === index ? "is-active" : ""}
            src={slide.src}
            alt={slide.alt}
            width={1392}
            height={752}
            loading={slideIndex === 0 ? "eager" : "lazy"}
            decoding="async"
            aria-hidden={slideIndex !== index}
          />
        ))}
      </div>
      <figcaption className="v2-event-slides-bar">
        <button
          type="button"
          aria-label="Previous image"
          onClick={() => step(-1)}
        >
          ←
        </button>
        <span aria-hidden="true">
          {index + 1} / {slides.length}
        </span>
        <button type="button" aria-label="Next image" onClick={() => step(1)}>
          →
        </button>
      </figcaption>
    </figure>
  );
}

function readStoredPick(): string | null {
  try {
    return window.localStorage.getItem(PICK_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Event Horizon voting page. The pick is real but local: it is saved on
 * this device only (localStorage) and the page says so. No totals, counts
 * or results are shown because there is no backend collecting them.
 */
export function V2EventHorizonPage() {
  const [pick, setPick] = useState<string | null>(readStoredPick);

  const choose = (pieceId: string) => {
    setPick(pieceId);
    try {
      window.localStorage.setItem(PICK_STORAGE_KEY, pieceId);
    } catch {
      // Private-mode storage can throw; the pick still shows for this visit.
    }
  };

  const pickedPiece = psychedelicPieces.find((piece) => piece.id === pick);

  return (
    <V2CustomerShell
      title="Event Horizon"
      eyebrow="CREW v2 / event horizon"
      atmosphere="drop"
      wide
    >
      <div className="v2-event-page">
        <section
          className="v2-event-hero"
          data-reveal
          aria-labelledby="v2-event-title"
        >
          <p className="v2-eyebrow">Event Horizon / Vote</p>
          <h1 id="v2-event-title">
            One gravity. <em>Five plates.</em>
          </h1>
          <p>
            Every back print is held in the same orbit. Hover to pull one out of
            the dark, pick the world you want to live in — then follow it to the
            garment. The garment is the same weight, cut and finish either way.
          </p>
        </section>

        <EventHorizonSlideshow />

        <form
          className="v2-event-vote"
          data-reveal
          onSubmit={(event) => event.preventDefault()}
        >
          <fieldset>
            <legend>Pick the world you want to live in</legend>
            <div className="v2-event-orbit" aria-hidden="true" />
            <div className="v2-event-grid">
              {psychedelicPieces.map((piece, index) => {
                const product =
                  psychedelicProducts[index % psychedelicProducts.length];
                const picked = pick === piece.id;
                return (
                  <div
                    className="v2-event-item"
                    key={piece.id}
                    style={{ "--accent": piece.accent } as CSSProperties}
                  >
                    <label className="v2-event-card">
                      <input
                        className="v2-event-radio"
                        type="radio"
                        name="event-horizon-world"
                        value={piece.id}
                        checked={picked}
                        onChange={() => choose(piece.id)}
                      />
                      <img
                        src={psychedelicThumb(piece.artwork)}
                        alt={`${piece.name} back print`}
                        width={420}
                        height={560}
                        loading="lazy"
                        decoding="async"
                      />
                      <span className="v2-event-card-top">
                        <span>
                          0{index + 1} · {piece.world.glyph} {piece.world.name}
                        </span>
                        {picked && (
                          <span className="v2-event-picked">Your pick</span>
                        )}
                      </span>
                      <strong>{piece.name}</strong>
                      <em>“{piece.line}”</em>
                      <small>{piece.world.realm}</small>
                      <span className="v2-event-price">
                        {formatCurrency(product.price, product.currency)}
                      </span>
                    </label>
                    <Link
                      className="v2-event-open"
                      to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
                      aria-label={`Open the ${piece.name} garment in the room`}
                    >
                      Open the garment ↗
                    </Link>
                  </div>
                );
              })}
            </div>
          </fieldset>
          <p className="v2-event-status" role="status">
            {pickedPiece
              ? `Saved on this device: ${pickedPiece.name}. Change it any time — this device only, no account needed.`
              : "No pick yet — choose a world above and your vote is saved on this device."}
          </p>
        </form>
      </div>
    </V2CustomerShell>
  );
}
