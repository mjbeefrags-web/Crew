import { useCallback, useEffect, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useWorldNavigate } from "../lib/worldTransition";
import { SacredSigil } from "./SacredSigil";
import { BlackHoleCanvas } from "./BlackHoleCanvas";
import { SacredRing } from "./SacredRing";
import { ArtUniverse } from "./ArtUniverse";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";
import { psychedelicProducts } from "../data/psychedelicProducts";
import { formatCurrency } from "../utils/formatCurrency";

/**
 * The world layer for Storefront v2.
 *
 * Everything here is CSS and SVG. The old site carried the same ideas —
 * a star field, Kepler-paced planets, sacred geometry, a black hole, five art
 * plates you hover into — but on WebGL and full-viewport compositing. These
 * versions keep the construction and drop the cost, so the atmosphere can stay
 * on every visit without heating a laptop.
 */

const PLANETS = [
  { name: "mercury", color: "#a89c8e", size: 8, period: 18, drift: 190 },
  { name: "venus", color: "#e2c294", size: 12, period: 26, drift: 250 },
  { name: "earth", color: "#72cfdf", size: 15, period: 34, drift: 310 },
  { name: "mars", color: "#cc7057", size: 11, period: 46, drift: 380 },
  { name: "jupiter", color: "#ded0ae", size: 22, period: 62, drift: 460 },
  { name: "saturn", color: "#d9c79a", size: 19, period: 78, drift: 540 },
  { name: "uranus", color: "#9fd8e0", size: 14, period: 96, drift: 640 },
  { name: "neptune", color: "#6f8fe0", size: 14, period: 118, drift: 760 },
] as const;

/** One planet on one orbit ring. `slow` is the wide drift around the hole. */
function Orbit({
  planet,
  index,
  slow = false,
}: {
  planet: (typeof PLANETS)[number];
  index: number;
  slow?: boolean;
}) {
  return (
    <span
      className={`v2-orbit v2-orbit--${index + 1}`}
      style={
        {
          "--period": `${slow ? planet.drift : planet.period}s`,
          "--planet-size": `${planet.size}px`,
          "--planet-color": planet.color,
        } as CSSProperties
      }
    >
      <i className="v2-planet">
        {planet.name === "earth" && (
          <span className="v2-planet-moon-orbit" aria-hidden="true">
            <i className="v2-planet-moon" />
          </span>
        )}
      </i>
    </span>
  );
}

/** Star field, geometry and planets behind the hero. Decorative only. */
export function V2Cosmos() {
  return (
    <div className="v2-cosmos" aria-hidden="true" data-motion-scope>
      <div className="v2-stars" />
      <div className="v2-aurora" />
      <div className="v2-sigil">
        <SacredSigil variant="iris" />
      </div>
      <div className="v2-cosmos-ring4d" aria-hidden="true">
        <SacredRing />
      </div>
      <div className="v2-system">
        {PLANETS.map((planet, index) => (
          <Orbit key={planet.name} planet={planet} index={index} />
        ))}
      </div>
      <div className="v2-comet" />
    </div>
  );
}

/**
 * Three new pack arts joining the five prints around the event horizon.
 * Each art is linked to the room world it belongs to thematically.
 */
const HOLE_ARTS = [
  {
    src: "/media/worlds/trip-01-print-start.webp",
    alt: "Print Start: a doorway under a giant eye, rainbow stairs below",
    title: "Print Start",
    pieceId: "mind-03",
    ring: "inner",
  },
  {
    src: "/media/worlds/trip-02-endless-feed.webp",
    alt: "Endless Feed: a figure scrolling into a vortex of eyes",
    title: "Endless Feed",
    pieceId: "mind-02",
    ring: "outer",
  },
  {
    src: "/media/worlds/trip-03-lost-frequency.webp",
    alt: "Lost Frequency: a marble bust wearing rainbow headphones among planets",
    title: "Lost Frequency",
    pieceId: "mind-04",
    ring: "outer",
  },
] as const;

function orbitPosition(angleDeg: number, rx: number, ry: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    left: `${50 + Math.cos(rad) * rx}%`,
    top: `${50 + Math.sin(rad) * ry}%`,
  };
}

/**
 * The black hole: one event horizon, eight plates held in orbit.
 * Hover pulls a plate out of the ring and reveals its world; the plate is
 * still a link to the piece, so the theatre always ends in commerce.
 */
export function V2BlackHole() {
  type HoleItem = {
    key: string;
    src: string;
    alt: string;
    title: string;
    meta: string;
    accent: string;
    href: string;
  };
  const printItem = (piece: (typeof psychedelicPieces)[number]): HoleItem => {
    const product =
      psychedelicProducts[
        psychedelicPieces.indexOf(piece) % psychedelicProducts.length
      ];
    return {
      key: piece.id,
      src: psychedelicThumb(piece.artwork),
      alt: `${piece.name} back print`,
      title: piece.name,
      meta: `${piece.world.glyph} ${piece.world.name} · ${formatCurrency(product.price, product.currency)}`,
      accent: piece.accent,
      href: `/v2/products/${product.slug}`,
    };
  };
  const artItem = (art: (typeof HOLE_ARTS)[number]): HoleItem => {
    const piece = psychedelicPieces.find((p) => p.id === art.pieceId)!;
    return {
      key: art.src,
      src: art.src,
      alt: art.alt,
      title: art.title,
      meta: `${piece.world.glyph} ${piece.world.name}`,
      accent: piece.accent,
      href: `/v2/drops/psychedelic-minds?piece=${art.pieceId}&entered=1`,
    };
  };
  const innerItems: HoleItem[] = [
    printItem(psychedelicPieces[0]),
    printItem(psychedelicPieces[1]),
    ...HOLE_ARTS.filter((a) => a.ring === "inner").map(artItem),
  ];
  const outerItems: HoleItem[] = [
    printItem(psychedelicPieces[2]),
    printItem(psychedelicPieces[3]),
    printItem(psychedelicPieces[4]),
    ...HOLE_ARTS.filter((a) => a.ring === "outer").map(artItem),
  ];

  const renderRing = (
    items: HoleItem[],
    ringClass: string,
    rx: number,
    ry: number,
    offsetDeg: number,
  ) => (
    <div className={`v2-event-ring ${ringClass}`}>
      {items.map((item, index) => (
        <span
          key={item.key}
          className="v2-event-slot"
          style={
            {
              ...orbitPosition(
                offsetDeg + (360 / items.length) * index,
                rx,
                ry,
              ),
              "--plate-accent": item.accent,
              "--accent": item.accent,
            } as CSSProperties
          }
        >
          <span className="v2-event-counter">
            <Link
              to={item.href}
              className="v2-hole-plate"
              aria-label={`${item.title} — ${item.meta}`}
            >
              <img
                src={item.src}
                alt={item.alt}
                width={420}
                height={560}
                loading="lazy"
                decoding="async"
              />
              <span className="v2-hole-plate-meta">
                <b>{item.title}</b>
                <small>{item.meta}</small>
              </span>
            </Link>
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <section
      className="v2-hole"
      id="black-hole"
      aria-labelledby="v2-hole-title"
      data-motion-scope
    >
      <header className="v2-section-head">
        <div>
          <p className="v2-eyebrow">The singularity</p>
          <h2 id="v2-hole-title">
            One gravity. <em>Eight plates.</em>
          </h2>
        </div>
        <p className="v2-section-note">
          Every back print is held in the same orbit. Hover to pull one out of
          the dark, then follow it to the garment.{" "}
          <Link className="v2-hole-vote" to="/v2/event-horizon">
            Vote your world ↗
          </Link>
        </p>
      </header>

      <div className="v2-hole-stage">
        {/* The hole itself, in its own box: on phones it stacks above the
            plates instead of disappearing behind a list. */}
        <div className="v2-hole-viz" aria-hidden="true">
          <div className="v2-hole-geometry">
            <SacredSigil variant="iris" />
          </div>
          <div className="v2-hole-ring4d">
            <SacredRing />
          </div>
          <span className="v2-shop-orbit v2-shop-orbit--1">
            <span className="v2-shop-planetwrap">
              <i className="v2-solar-planet v2-solar-planet--earth" />
              <span className="v2-geo-moon-orbit">
                <i className="v2-geo-moon" />
              </span>
            </span>
          </span>
          <span className="v2-shop-orbit v2-shop-orbit--2">
            <span className="v2-shop-planetwrap">
              <i className="v2-solar-planet v2-solar-planet--mars" />
            </span>
          </span>
          <div className="v2-hole-halo" />
          <BlackHoleCanvas />
          <p className="v2-hole-centre">
            EVENT HORIZON <span>/ 02</span>
          </p>
        </div>

        <div
          className="v2-hole-plates"
          role="group"
          aria-label="Eight prints orbiting the event horizon"
        >
          {renderRing(innerItems, "v2-event-ring--inner", 30, 27, -90)}
          {renderRing(outerItems, "v2-event-ring--outer", 44, 33, -54)}
        </div>
      </div>
    </section>
  );
}

/**
 * The old "universe of arts" opening, ported as-is: five plates floating in
 * their own perspective space, each hover opening a CSS world, each click
 * falling through to the room. Same interaction, new frame.
 */
export function V2Doors() {
  return (
    <section className="v2-doors" id="doors" aria-labelledby="v2-doors-title">
      <header className="v2-section-head">
        <div>
          <p className="v2-eyebrow">The five doors</p>
          <h2 id="v2-doors-title">
            Hover a world. <em>Fall into it.</em>
          </h2>
        </div>
        <p className="v2-section-note">
          The original Crewww opening, kept intact: five plates, five generated
          worlds, no two the same. Move across them to open a door.
        </p>
      </header>

      <div className="v2-doors-stage">
        <ArtUniverse v2 />
      </div>
      <p className="v2-doors-hint" aria-hidden="true">
        HOVER TO OPEN / CLICK TO TRAVEL ↗
      </p>
    </section>
  );
}

/**
 * The waiting room. The room itself is stateful and loads another world, so
 * this is the threshold: geometry, the eye, a signal bar and an honest wait.
 * Skippable, instant for reduced-motion visitors, and it lands on the real
 * Psychedelic Minds room.
 */
export function V2WaitingRoom({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const worldNavigate = useWorldNavigate();

  const enter = useCallback(
    () => worldNavigate("/v2/drops/psychedelic-minds?entered=1"),
    [worldNavigate],
  );

  useEffect(() => {
    if (!open) return undefined;
    const reduce =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const quick =
      reduce || document.documentElement.dataset.graphics === "still";
    const timer = window.setTimeout(enter, quick ? 800 : 2400);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose, enter]);

  if (!open) return null;

  return (
    <div
      className="v2-wait"
      role="dialog"
      aria-modal="true"
      aria-label="Waiting room"
    >
      <div className="v2-wait-sigil" aria-hidden="true">
        <SacredSigil variant="curtain" />
      </div>
      <div className="v2-wait-eye" aria-hidden="true">
        <i className="v2-wait-iris" />
        <i className="v2-wait-pupil" />
      </div>
      <p className="v2-eyebrow">The threshold</p>
      <h2>
        The room is <em>tuning in.</em>
      </h2>
      <p className="v2-wait-copy">
        Five worlds, one garment at a time. Loading the print, the palette and
        the sound.
      </p>
      <div className="v2-wait-bar" aria-hidden="true">
        <i />
      </div>
      <div className="v2-wait-actions">
        <button type="button" className="v2-btn v2-btn--solid" onClick={enter}>
          Skip the wait <span>→</span>
        </button>
        <button
          type="button"
          className="v2-btn v2-btn--ghost"
          onClick={onClose}
        >
          Stay in the shop
        </button>
      </div>
      <p className="v2-wait-note" aria-hidden="true">
        SIGNAL 02 / PSYCHEDELIC MINDS / CAIRO
      </p>
    </div>
  );
}

/** The loading screen: geometry drawn on, wordmark, signal bar. */
export function V2Loading({ label = "Tuning the signal" }: { label?: string }) {
  return (
    <div className="v2-load" role="status">
      <div className="v2-load-sigil" aria-hidden="true">
        <SacredSigil variant="curtain" />
      </div>
      <p className="v2-load-word">
        CREW<sup>®</sup>
      </p>
      <div className="v2-load-bar" aria-hidden="true">
        <i />
      </div>
      <p className="v2-load-label">{label}</p>
    </div>
  );
}
