import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Link } from "react-router-dom";
import type { Product } from "../../domain/product";
import { isCovered, subscribeGraphics } from "../../lib/graphicsBudget";
import { useSeo } from "../../lib/useSeo";
import { editorials, type Editorial } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { FEATURES } from "../../config/features";
import { carryMe, middleOf, readyToCarry } from "../lib/carry";
import { hear, useSound } from "../sound/sound";
import { unitPrice, useAllProducts } from "../lib/catalog";
import { Price } from "../ui/Price";
import { leadColour } from "../lib/lead";
import { photoFor } from "../data/editorial";
import { psychedelicThumb } from "../../data/psychedelic";
import { DropInColour } from "../ui/DropInColour";
import { RailBand } from "../ui/RailBand";
import { PrintLoupe } from "../ui/PrintLoupe";
import { worldOf } from "../world/scene";

/** Two cut-outs from each print that jump out of its cover when you point
 *  at it (as on the shop): where in the strip of cut-outs, and which side. */
const COVER_POPS = [
  { at: 20, side: "a" },
  { at: 80, side: "b" },
] as const;

type Piece = { editorial: Editorial; product?: Product };

/**
 * The flight (ray-traced shader, plates, rail) is its own chunk: shoppers who
 * land on the shop or a product page never download it, and on Home it loads
 * alongside the first paint instead of inside the entry. The prerender waits
 * for it, so the static page still carries its captions.
 */
const Voyage = lazy(() =>
  import("../horizon/Voyage").then((module) => ({ default: module.Voyage })),
);

/** Editorial order, joined to live catalogue data by slug. */
function usePieces(): { pieces: Piece[]; error: boolean } {
  const query = useAllProducts();
  const products = query.data ?? [];
  const pieces = editorials.map((editorial) => ({
    editorial,
    product: products.find((item) => item.slug === editorial.slug),
  }));
  return { pieces, error: query.isError };
}

function PiecePrice({ product }: { product?: Product }) {
  if (!product)
    return <span className="price price--pending" aria-hidden="true" />;
  return (
    <Price
      amount={unitPrice(product)}
      currency={product.currency}
      compareAt={product.salePrice ? product.price : undefined}
    />
  );
}

/**
 * The five, under the hero: each artwork on a card that opens the piece.
 * Buying happens on the plates that come out of the black hole and in the
 * shop, so the first screen carries one action (Shop the collection).
 */
function Orbit({
  pieces,
  feed,
}: {
  pieces: Piece[];
  feed: RefObject<string | null>;
}) {
  return (
    <ol className="orbit" aria-label="The five pieces">
      {pieces.map((piece, index) => (
        <OrbitCard
          key={piece.editorial.slug}
          piece={piece}
          index={index}
          feed={feed}
        />
      ))}
    </ol>
  );
}

function OrbitCard({
  piece,
  index,
  feed,
}: {
  piece: Piece;
  index: number;
  feed: RefObject<string | null>;
}) {
  const { editorial, product } = piece;
  const world = worldOf(editorial.slug);
  // The cut-outs are fetched the first time someone points at the cover or
  // tabs to it, not with the page: most visitors never ask for them.
  const [awake, setAwake] = useState(false);
  const wake = () => {
    setAwake(true);
    // The hole above takes on this print's colours while you are on it.
    feed.current = editorial.tint;
  };
  const rest = () => {
    if (feed.current === editorial.tint) feed.current = null;
  };
  return (
    <li
      className="orbit-card"
      style={{ "--tint": editorial.tint, "--i": index } as React.CSSProperties}
      onPointerEnter={wake}
      onFocus={wake}
      onPointerLeave={rest}
      onBlur={rest}
    >
      <Link className="orbit-item" to={`/shop/${editorial.slug}`}>
        <span className="orbit-media">
          {world &&
            awake &&
            COVER_POPS.map((pop) => (
              <span
                className={`orbit-pop orbit-pop--${pop.side}`}
                key={pop.at}
                aria-hidden="true"
              >
                <img
                  src={`/images/pops/${world}.webp`}
                  style={{ objectPosition: `${pop.at}% 0` }}
                  alt=""
                  width={224}
                  height={224}
                  decoding="async"
                />
              </span>
            ))}
          <img
            className="orbit-art"
            src={psychedelicThumb(editorial.artwork)}
            alt=""
            width={420}
            height={590}
            loading={index < 3 ? "eager" : "lazy"}
            fetchPriority={index === 0 ? "high" : "auto"}
            decoding="async"
          />
        </span>
        <span className="orbit-name">{editorial.title}</span>
        <PiecePrice product={product} />
      </Link>
    </li>
  );
}

function Chapter({ piece, flip }: { piece: Piece; flip: boolean }) {
  const { editorial, product } = piece;
  const colour = product ? leadColour(product) : "Black";
  const photo = photoFor(editorial.slug, colour, product?.imageUrl ?? "");
  return (
    <article
      id={`chapter-${editorial.slug}`}
      className={`chapter${flip ? " chapter--flip" : ""}`}
      style={{ ["--tint" as string]: editorial.tint }}
      aria-labelledby={`ch-${editorial.slug}`}
    >
      <div className="chapter-art">
        <img
          src={editorial.artwork}
          alt={`${editorial.title} back print artwork`}
          width={664}
          height={900}
          loading="lazy"
          decoding="async"
        />
        {photo && (
          <img
            className="chapter-photo"
            src={photo}
            alt={`${editorial.title} hoodie${colour ? ` in ${colour}` : ""}`}
            width={400}
            height={400}
            loading="lazy"
            decoding="async"
          />
        )}
      </div>
      <div className="chapter-text">
        <p className="chapter-world">{editorial.world}</p>
        <h3 id={`ch-${editorial.slug}`} className="chapter-title">
          {editorial.title}
        </h3>
        <blockquote className="chapter-line">
          <p>“{editorial.line}”</p>
          <footer>Printed on the back of the garment</footer>
        </blockquote>
        <div className="chapter-buy">
          <PiecePrice product={product} />
          {product && (
            <ul
              className="swatches"
              aria-label={`${product.colors.length} colours`}
            >
              {product.colors.map((item) => (
                <li
                  key={item.name}
                  title={item.name}
                  style={{ background: item.value }}
                >
                  <span className="visually-hidden">{item.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Link className="btn btn--light" to={`/shop/${editorial.slug}`}>
          View {editorial.title}
        </Link>
      </div>
    </article>
  );
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * "02 / 05": where you are in the five chapters, and a dot for each one to
 * jump straight to it. It rides along at the top of the section while you
 * read, so the length of the page is never a surprise.
 */
function ChapterIndex({ pieces }: { pieces: Piece[] }) {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const chapters = pieces
      .map(({ editorial }) =>
        document.getElementById(`chapter-${editorial.slug}`),
      )
      .filter((element): element is HTMLElement => Boolean(element));
    // The chapter crossing the middle band of the screen is the current one.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = chapters.indexOf(entry.target as HTMLElement);
          if (index >= 0) setCurrent(index);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    chapters.forEach((chapter) => observer.observe(chapter));
    return () => observer.disconnect();
  }, [pieces]);

  const now = pieces[current]?.editorial;
  return (
    <nav className="ch-index" aria-label="Chapters">
      <p className="ch-count">
        <span className="ch-num">{pad(current + 1)}</span>
        <span className="ch-of"> / {pad(pieces.length)}</span>
        <span className="ch-name">{now?.title}</span>
      </p>
      <ol>
        {pieces.map(({ editorial }, index) => (
          <li key={editorial.slug}>
            <a
              href={`#chapter-${editorial.slug}`}
              aria-current={index === current ? "location" : undefined}
              title={editorial.title}
            >
              <span className="visually-hidden">
                Chapter {index + 1}: {editorial.title}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Where the hole sits in the first screen. */
const HOLE = { wide: [0.66, 0.4], narrow: [0.5, 0.22], size: 0.62 } as const;

/** With sound on, the hole is heard while it is on screen. */
function useHeard(ref: RefObject<HTMLElement | null>) {
  const on = useSound((state) => state.on);
  useEffect(() => {
    const element = ref.current;
    if (!on || !element || typeof IntersectionObserver === "undefined")
      return undefined;
    let seen = false;
    const say = () =>
      hear(
        "hero",
        seen && !isCovered() ? { near: 0.4, tension: 0, inside: 0 } : null,
      );
    const observer = new IntersectionObserver(([entry]) => {
      seen = Boolean(entry?.isIntersecting);
      say();
    });
    observer.observe(element);
    const stop = subscribeGraphics(say);
    return () => {
      observer.disconnect();
      stop();
      hear("hero", null);
    };
  }, [on, ref]);
}

export function HomePage() {
  const hole = useRef<HTMLButtonElement | null>(null);
  useHeard(hole);
  const { pieces, error } = usePieces();
  const feed = useRef<string | null>(null);
  useSeo({
    title: "CREW — psychedelic streetwear",
    description:
      "CREW makes psychedelic streetwear. Drop 02, Psychedelic Minds: five hoodies, each with a full-colour back print of its own world.",
    path: "/",
    image: editorials[0]?.artwork,
  });

  return (
    <>
      <section className="hz" aria-labelledby="hz-title">
        <Horizon
          className="hz-canvas"
          ate
          backdrop={{ kind: "mark" }}
          placement={HOLE}
          pointer
          feed={feed}
        />
        {/* The hole is the way in: the button is its shadow. */}
        <div className="hz-hole">
          <button
            ref={hole}
            type="button"
            className="hz-carry"
            onPointerEnter={readyToCarry}
            onFocus={readyToCarry}
            onClick={(event) =>
              carryMe(
                middleOf(
                  event.currentTarget.closest(".hz")?.querySelector("canvas"),
                  HOLE,
                ),
              )
            }
          >
            Carry me
            <span className="visually-hidden"> through the five worlds</span>
          </button>
        </div>
        <div className="hz-copy">
          <p className="hz-kicker">
            <span className="hz-kicker-dot" aria-hidden="true" />
            Drop 02 · Out now
          </p>
          <h1 id="hz-title" className="hz-title">
            Psychedelic Minds
          </h1>
          <p className="hz-lede">
            CREW psychedelic streetwear, Drop 02. Five hoodies, each carrying a
            full-colour print across the back, each print a world of its own.
          </p>
          <div className="hz-actions">
            <Link className="btn btn--light" to="/shop">
              Shop the collection
            </Link>
            <a
              className="btn btn--line"
              href={FEATURES.voyage ? "#voyage" : "#five"}
            >
              Meet the five
            </a>
          </div>
        </div>
        <Orbit pieces={pieces} feed={feed} />
        {FEATURES.voyage && (
          <a className="hz-scroll" href="#voyage">
            <span>Scroll to fly in</span>
            <i aria-hidden="true" />
          </a>
        )}
      </section>

      <RailBand products={pieces.flatMap(({ product }) => product ?? [])} />

      {/* v2: the scroll flight around the black hole. Off with VITE_FEATURE_VOYAGE=false. */}
      {FEATURES.voyage && (
        <Suspense fallback={<div id="voyage" className="voyage" />}>
          <Voyage pieces={pieces} />
        </Suspense>
      )}

      {error && (
        <p className="notice notice--error" role="alert">
          Prices and availability could not be loaded. The pieces are still
          here; refresh to try again.
        </p>
      )}

      {/* With the voyage on, the five live in the black hole instead. */}
      {!FEATURES.voyage && (
        <section className="five" id="five" aria-labelledby="five-title">
          <header className="section-head">
            <h2 id="five-title">Five prints, five worlds</h2>
            <p>
              Every piece in Psychedelic Minds is built around one artwork. The
              garment is the canvas: the print runs the full back.
            </p>
            <Link className="link section-link" to="/looks">
              See all five side by side
            </Link>
          </header>
          <ChapterIndex pieces={pieces} />
          {pieces.map((piece, index) => (
            <Chapter
              key={piece.editorial.slug}
              piece={piece}
              flip={index % 2 === 1}
            />
          ))}
        </section>
      )}

      <section className="story" aria-labelledby="story-title">
        <div className="story-inner">
          <h2 id="story-title">The print is the point</h2>
          <p>
            CREW is psychedelic streetwear. Each piece is built around one
            artwork, printed in full colour across the back of the garment, so
            what you wear is the picture itself.
          </p>
          <Link className="btn btn--line" to="/about">
            About CREW
          </Link>
        </div>
        <PrintLoupe editorial={editorials[1] ?? editorials[0]!} />
      </section>

      <div className="closing">
        <DropInColour title="All five, in every colour">
          <Link className="btn btn--light" to="/shop">
            Shop the collection
          </Link>
        </DropInColour>
      </div>
    </>
  );
}
