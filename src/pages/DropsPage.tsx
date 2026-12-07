import { lazy, Suspense, useEffect } from "react";
import type { CSSProperties } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  drops,
  getDrop,
  psychedelicCover,
  psychedelicLineup,
} from "../data/drops";
import { psychedelicPieces } from "../data/psychedelic";
import { psychedelicProducts } from "../data/psychedelicProducts";
import { useCommerceStore } from "../state/commerceStore";
import { trackEvent } from "../lib/insights";
import { ColorwayMatrix } from "../components/ColorwayMatrix";
import { BlackHoleCanvas } from "../components/BlackHoleCanvas";

const DropExperience = lazy(() =>
  import("../components/DropExperience").then((module) => ({
    default: module.DropExperience,
  })),
);

/**
 * The drops hero corner: the same live accretion simulation as the home
 * black hole, orbited by five planets on each of two rings (inner races,
 * outer drifts back; planets counter-rotate so their lit faces keep
 * looking at the hole). Pure decor — `aria-hidden`, no pointer events,
 * paused off-screen via the shared motion scope, one still frame for
 * reduced motion (the canvas budget handles that).
 */
const DROP_PLANETS = [
  {
    size: 15,
    bg: "radial-gradient(circle at 35% 32%, #fff3cf, #f5a83d 58%, #8a4d12)",
  },
  {
    size: 11,
    bg: "radial-gradient(circle at 35% 32%, #f3ffd8, #b7d94e 58%, #4d6414)",
  },
  {
    size: 13,
    bg: "radial-gradient(circle at 35% 32%, #ffe3f1, #ee5fa2 58%, #7c2150)",
  },
  {
    size: 10,
    bg: "radial-gradient(circle at 35% 32%, #e9e2ff, #8b6fd8 58%, #3c2a6e)",
  },
  {
    size: 12,
    bg: "radial-gradient(circle at 35% 32%, #ddf6ff, #58b7dd 58%, #1c4d66)",
  },
] as const;

function DropsOrbitHole() {
  const rings = [
    { className: "drops-hole-ring--inner", offset: 18 },
    { className: "drops-hole-ring--outer", offset: 54 },
  ] as const;
  return (
    <div className="drops-hole" aria-hidden="true" data-motion-scope>
      <BlackHoleCanvas />
      {rings.map((ring) => (
        <div
          key={ring.className}
          className={`drops-hole-ring ${ring.className}`}
        >
          {DROP_PLANETS.map((planet, index) => {
            const rad = (((ring.offset + index * 72) % 360) * Math.PI) / 180;
            return (
              <span
                key={index}
                className="drops-hole-planet"
                style={{
                  left: `${50 + Math.cos(rad) * 50}%`,
                  top: `${50 + Math.sin(rad) * 50}%`,
                }}
              >
                <i
                  style={
                    {
                      width: planet.size,
                      height: planet.size,
                      background: planet.bg,
                    } as CSSProperties
                  }
                />
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function DropsIndexPage({ v2 = false }: { v2?: boolean }) {
  const roomPath = v2
    ? `/v2/products/${psychedelicProducts[0].slug}`
    : "/drops/psychedelic-minds";
  const productPath = (index: number) =>
    v2
      ? `/v2/products/${psychedelicProducts[index]?.slug ?? psychedelicProducts[0].slug}`
      : `/drops/${drops[index]?.slug ?? ""}`;

  return (
    <div className="storefront-page drops-index-page">
      <section
        className="drops-index-hero"
        data-reveal
        style={{
          backgroundImage: `linear-gradient(90deg,rgba(10,9,11,.94),rgba(10,9,11,.35)),url(${psychedelicCover})`,
        }}
      >
        <div className="drops-index-artwall" aria-hidden="true">
          {psychedelicPieces.map((piece) => (
            <img key={piece.id} src={piece.artwork} alt="" loading="lazy" />
          ))}
        </div>
        <DropsOrbitHole />
        <p className="store-eyebrow">CREW / CONCEPT 02 / PSYCHEDELIC MINDS</p>
        <h1>
          Enter the <em>drop.</em>
        </h1>
        <p>
          Five pieces. Five states of mind. Every hoodie is an item with a story
          — open one and the room changes around it.
        </p>
        <Link className="text-link" to={roomPath}>
          SHOP PSYCHEDELIC MINDS ↗
        </Link>
        {!v2 && (
          <Link
            className="drops-classic-link"
            to="/drops/time-doesnt-exist-here"
          >
            PRESS START / CLASSIC CHAMBER ↗
          </Link>
        )}
      </section>
      <Link to={roomPath} className="drops-trip-entry" data-reveal>
        <span>CONCEPT 02 / IMMERSIVE ROOM</span>
        <h2>
          Feel the <em>frequency.</em>
        </h2>
        <p>A living psychedelic world. Five pieces, five moods, one trip.</p>
        <b>OPEN THE FIRST PIECE ↗</b>
      </Link>
      <section className="drops-index-grid" data-reveal>
        {drops.map((drop, index) => (
          <Link
            key={drop.slug}
            to={productPath(index)}
            className="drop-index-card"
          >
            <div className="drop-index-media">
              <img
                src={drop.plate}
                alt={`${drop.name} artwork plate`}
                loading="lazy"
              />
              <span>{drop.number}</span>
            </div>
            <div className="drop-index-copy">
              <p>
                DESIGN {drop.number} · {drop.signal}
              </p>
              <h2>{drop.name}</h2>
              <p className="drop-index-world">
                {psychedelicPieces[index]?.world.name}
              </p>
              <p>“{drop.line}”</p>
              <b>OPEN THE DROP ↗</b>
            </div>
            <span className="drop-index-order">0{index + 1}</span>
          </Link>
        ))}
      </section>
      <ColorwayMatrix v2={v2} />
      <section className="drops-lineup" data-reveal>
        <img
          src={psychedelicLineup}
          alt="Full psychedelic minds hoodie lineup"
          loading="lazy"
        />
        <div>
          <p className="store-eyebrow">THE FULL LINEUP / SIX COLOURWAYS</p>
          <h2>
            Pick your
            <br />
            <em>frequency.</em>
          </h2>
          <p>
            White · Deep Red · Black · Chocolate Brown · Petrol Blue.
            Full-colour DTG back print with the CREW chest mark.
          </p>
        </div>
      </section>
    </div>
  );
}

export function DropPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const drop = getDrop(slug);
  const addCartLine = useCommerceStore((state) => state.addCartLine);

  useEffect(() => {
    if (drop) trackEvent("drop_view", { dropSlug: drop.slug });
  }, [drop?.slug]);

  if (!drop)
    return (
      <div className="storefront-page route-fallback">
        <p className="store-eyebrow">CREW / DROP NOT FOUND</p>
        <h1>
          Not in
          <br />
          <em>this drop.</em>
        </h1>
        <Link className="text-link" to="/drops">
          BACK TO THE DROPS ↗
        </Link>
      </div>
    );
  const index = Math.max(
    0,
    drops.findIndex((item) => item.slug === slug),
  );
  const product = psychedelicProducts[index] ?? psychedelicProducts[0];
  return (
    <Suspense
      fallback={
        <div className="catalog-skeleton" role="status">
          OPENING THE DROP CHAMBER…
        </div>
      }
    >
      <DropExperience
        key={drop.slug}
        drop={drop}
        onExit={() => navigate("/drops")}
        onSelectDrop={(next) => navigate(`/drops/${next}`)}
        onColorwayChange={(colorway) =>
          trackEvent("drop_colorway", { dropSlug: drop.slug, query: colorway })
        }
        onAddToBag={(colorway, size) => {
          addCartLine({
            productId: product.id,
            size,
            color: colorway,
            quantity: 1,
          });
          trackEvent("drop_add", {
            dropSlug: drop.slug,
            productSlug: product.slug,
            query: `${colorway}/${size}`,
          });
        }}
      />
    </Suspense>
  );
}
