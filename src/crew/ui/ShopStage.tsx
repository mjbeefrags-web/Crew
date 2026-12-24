import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { psychedelicThumb } from "../../data/psychedelic";
import type { Product } from "../../domain/product";
import {
  editorialFor,
  editorials,
  hasBakedLabel,
  modelSetFor,
  photoFor,
  photoSrcSet,
  productTitle,
} from "../data/editorial";
import { thing, THINGS } from "../data/things";
import { isSoldOut, unitPrice } from "../lib/catalog";
import { preloadProductPage, useMorphLink } from "../lib/morph";
import { worldOf } from "../world/laws";
import { Price } from "./Price";
import { Picture } from "./Picture";
import { leadColour } from "./ProductCard";
import { QuickBuy } from "./QuickBuy";

/**
 * The shop, browsed as curated: the line-up (every piece on the first
 * screen), then one screen per piece with the whole garment and everything
 * needed to buy it side by side, and a rail that says which piece you're at.
 */

const tintOf = (slug: string) => {
  const editorial = editorialFor(slug);
  return (editorial ? { "--tint": editorial.tint } : {}) as React.CSSProperties;
};

/** The name without the garment, for tight places. */
const shortTitle = (product: Product) =>
  productTitle(product.name).replace(/\s+Hoodie$/i, "");

/** A piece in the line-up. `product` is missing until the catalogue answers. */
type LineUpPiece = {
  slug: string;
  name: string;
  photo: string;
  product?: Product;
};

/** What is known before the catalogue answers: the pieces, not their prices. */
const EXPECTED: readonly LineUpPiece[] = editorials.map((piece) => ({
  slug: piece.slug,
  name: piece.title,
  photo: modelSetFor(piece.slug)?.back ?? piece.artwork,
}));

/** To a piece's own screen, carrying keyboard focus along. */
function goToPiece(event: React.MouseEvent, slug: string) {
  const stage = document.getElementById(slug);
  if (!stage || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  stage.scrollIntoView({
    behavior: still ? "auto" : "smooth",
    block: "start",
  });
  stage
    .querySelector<HTMLElement>(".feature-title a")
    ?.focus({ preventScroll: true });
}

/** Two things out of the print that jump into its strip when it is pointed
 *  at. Backgrounds, so nothing is fetched until then. */
function StripThings({ slug }: { slug: string }) {
  const world = worldOf(slug);
  if (!world) return null;
  return THINGS[world]
    .slice(0, 2)
    .map((name) => (
      <span
        key={name}
        className="lineup-thing"
        aria-hidden="true"
        style={{ "--thing": `url("${thing(name)}")` } as React.CSSProperties}
      />
    ));
}

/**
 * Every piece on the first screen. With no items yet it shows the pieces the
 * site knows about, so the photos are in the static HTML and start loading
 * with it; prices wait for the catalogue. Both states are the same list, so
 * nothing is swapped out when the catalogue arrives.
 */
export function LineUp({ items }: { items: readonly Product[] }) {
  const pieces: readonly LineUpPiece[] =
    items.length === 0
      ? EXPECTED
      : items.map((product) => ({
          slug: product.slug,
          name: shortTitle(product),
          photo: photoFor(product.slug, leadColour(product), product.imageUrl),
          product,
        }));
  return (
    <ul
      className="lineup"
      aria-label="The collection"
      aria-busy={items.length === 0 || undefined}
    >
      {pieces.map(({ slug, name, photo, product }, index) => {
        return (
          <li key={slug} style={tintOf(slug)}>
            <a
              className="lineup-piece"
              href={product ? `#${slug}` : `/shop/${slug}`}
              onClick={(event) => goToPiece(event, slug)}
            >
              <Picture src={photo} sizes="(max-width: 759px) 40vw, 36vw">
                <img
                  src={photo}
                  srcSet={photoSrcSet(photo)}
                  // Phones: the photo fills 72vw, but 3x screens don't need 3x
                  // pixels here. 40vw picks the 480 file, about 1.7x.
                  sizes="(max-width: 759px) 40vw, 36vw"
                  alt=""
                  width={800}
                  height={1000}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  decoding="async"
                />
              </Picture>
              <StripThings slug={slug} />
              <span className="lineup-label">
                <span className="lineup-name">{name}</span>
                {product ? (
                  <Price
                    className="lineup-price"
                    amount={unitPrice(product)}
                    currency={product.currency}
                    compareAt={product.salePrice ? product.price : undefined}
                  />
                ) : (
                  <span
                    className="price price--pending lineup-price"
                    aria-hidden="true"
                  />
                )}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Which piece is on screen, and a way to any other. */
export function PieceRail({ items }: { items: readonly Product[] }) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const onScreen = new Set<string>();
    // A line across the middle of the screen: whichever piece crosses it.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onScreen.add(entry.target.id);
          else onScreen.delete(entry.target.id);
        }
        setCurrent([...onScreen][0] ?? "");
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const { slug } of items) {
      const stage = document.getElementById(slug);
      if (stage) observer.observe(stage);
    }
    return () => observer.disconnect();
  }, [items]);
  return (
    <nav className="rail" aria-label="Pieces">
      {items.map((product) => {
        const editorial = editorialFor(product.slug);
        const here = current === product.slug;
        return (
          <a
            key={product.id}
            className="rail-piece"
            href={`#${product.slug}`}
            aria-current={here ? "true" : undefined}
            style={tintOf(product.slug)}
            onClick={(event) => goToPiece(event, product.slug)}
          >
            <img
              src={
                editorial
                  ? psychedelicThumb(editorial.artwork)
                  : product.imageUrl
              }
              alt=""
              width={120}
              height={160}
              decoding="async"
            />
            <span className="rail-name">{shortTitle(product)}</span>
          </a>
        );
      })}
    </nav>
  );
}

/** The description without the print's line when it opens with it (the stage
 *  already shows that line as a quote). */
function afterLine(description: string, line: string | undefined) {
  if (!line) return description;
  const clean = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const words = clean(line);
  // Not split(/(?<=…)/): a lookbehind is a syntax error in Safari before 16.4,
  // and takes the whole shop with it on an iPhone 6s or 7.
  const sentences = description.match(/[^.!?]+[.!?]*(?=\s|$)|\S+/g) ?? [];
  let taken = "";
  for (let index = 0; index < sentences.length; index += 1) {
    taken = clean(sentences.slice(0, index + 1).join(" "));
    if (taken === words)
      return (
        sentences
          .slice(index + 1)
          .join("")
          .trim() || description
      );
    if (!words.startsWith(taken)) break;
  }
  return description;
}

/**
 * Objects out of the piece's own print (scripts/cut-pops.py) that burst from
 * behind the photo as it scrolls in, then drift past at their own depths.
 */
function Pops({ slug }: { slug: string }) {
  const world = worldOf(slug);
  if (!world) return null;
  return (
    <span className="pops" aria-hidden="true">
      {[0, 20, 40, 60, 80, 100].map((at) => (
        <span className="pop" key={at}>
          <img
            src={`/images/pops/${world}.webp`}
            style={{ objectPosition: `${at}% 0` }}
            alt=""
            width={224}
            height={224}
            loading="lazy"
            decoding="async"
          />
        </span>
      ))}
    </span>
  );
}

type View = { key: "back" | "front" | "print"; label: string; src: string };

/** One piece, one screen. They alternate sides so the run reads like spreads. */
export function FeaturePlate({
  product,
  index = 0,
}: {
  product: Product;
  index?: number;
}) {
  const editorial = editorialFor(product.slug);
  const [colour, setColour] = useState(() => leadColour(product));
  const [viewKey, setViewKey] = useState<View["key"]>("back");
  const plateRef = useRef<HTMLElement | null>(null);
  const title = productTitle(product.name);
  const href = `/shop/${product.slug}`;
  const titleId = useId();
  const morph = useMorphLink();
  const go = {
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) =>
      morph(event, href, colour ? { colour } : undefined),
    onPointerEnter: () => void preloadProductPage(),
    onFocus: () => void preloadProductPage(),
  };

  // Only what was really photographed: the front exists in one colour.
  const models = modelSetFor(product.slug);
  const front = models?.colour === colour ? models?.fronts[0] : undefined;
  const views: View[] = [
    {
      key: "back",
      label: "Back",
      src: photoFor(product.slug, colour, product.imageUrl),
    },
    ...(front ? [{ key: "front", label: "Front", src: front } as View] : []),
    ...(editorial
      ? [{ key: "print", label: "Print", src: editorial.artwork } as View]
      : []),
  ];
  const view = views.find((item) => item.key === viewKey) ?? views[0]!;

  return (
    <article
      ref={plateRef}
      id={product.slug}
      className={`feature${index % 2 === 1 ? " feature--flip" : ""}`}
      aria-labelledby={titleId}
      style={
        {
          ...tintOf(product.slug),
          "--i": Math.min(index, 6),
        } as React.CSSProperties
      }
    >
      <div className="feature-media">
        <Pops slug={product.slug} />
        {/* The title link is the one tab stop; the photo repeats it for pointers. */}
        <Link
          className="feature-photo"
          to={href}
          state={colour ? { colour } : undefined}
          tabIndex={-1}
          aria-hidden="true"
          data-morph-source=""
          {...go}
        >
          {/* Keyed by what it shows: a new colour or view crossfades in. */}
          <span
            className={`feature-frame feature-frame--${view.key}`}
            key={view.src}
          >
            <Picture src={view.src} sizes="(max-width: 759px) 100vw, 50vw">
              <img
                className={
                  hasBakedLabel(view.src) ? "photo--crop-label" : undefined
                }
                src={view.src}
                srcSet={photoSrcSet(view.src)}
                sizes="(max-width: 759px) 100vw, 50vw"
                alt=""
                width={800}
                height={1000}
                loading="lazy"
                decoding="async"
              />
            </Picture>
          </span>
          {isSoldOut(product) && <span className="card-flag">Sold out</span>}
        </Link>
        {views.length > 1 && (
          <div
            className="feature-views"
            role="group"
            aria-label={`Views of ${title}`}
          >
            {views.map((item) => (
              <button
                key={item.key}
                type="button"
                className="feature-view"
                aria-pressed={item.key === view.key}
                onClick={() => setViewKey(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="feature-copy">
        {editorial && <p className="feature-world">{editorial.world}</p>}
        <h2 id={titleId} className="feature-title">
          <Link to={href} {...go}>
            {title}
          </Link>
        </h2>
        {editorial?.line && (
          <p className="feature-line">
            <span className="visually-hidden">Printed on the garment: </span>“
            {editorial.line}”
          </p>
        )}
        <div className="feature-buybox">
          <Price
            className="feature-price"
            amount={unitPrice(product)}
            currency={product.currency}
            compareAt={product.salePrice ? product.price : undefined}
          />
          {product.description && (
            <p className="feature-text">
              {afterLine(product.description, editorial?.line)}
            </p>
          )}
          <QuickBuy
            product={product}
            colour={colour}
            onColour={(next) => {
              setColour(next);
              // Show the colour just chosen; the print is the same in all.
              setViewKey("back");
            }}
            labels
            photo={() =>
              plateRef.current?.querySelector<HTMLImageElement>(
                ".feature-photo img",
              )
            }
          >
            <Link
              className="link feature-cta"
              to={href}
              state={colour ? { colour } : undefined}
              {...go}
            >
              View piece
              <span className="visually-hidden">: {title}</span>
            </Link>
            {editorial && (
              <Link
                className="link feature-enter"
                to={`${href}#world`}
                onPointerEnter={go.onPointerEnter}
                onFocus={go.onFocus}
              >
                Enter its world
                <span className="visually-hidden">: {editorial.world}</span>
              </Link>
            )}
          </QuickBuy>
        </div>
      </div>
    </article>
  );
}
