import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { Product } from "../../domain/product";
import {
  editorialFor,
  isModelPhoto,
  modelSetFor,
  photoAt,
  photoSrcSet,
  productTitle,
  studioPhoto,
  studioThumb,
} from "../data/editorial";
import { psychedelicThumb } from "../../data/psychedelic";
import { addPiece } from "../lib/addPiece";
import { colourInStock, unitPrice } from "../lib/catalog";
import { leadColour } from "../lib/lead";
import { preloadProductPage, useMorphLink } from "../lib/morph";
import { worldOf } from "../world/laws";
import { Choices, problemText, sizeHeld } from "./Choices";
import { Picture } from "./Picture";
import { Price } from "./Price";

/**
 * Under the Shop's rail: each hoodie on its own, out among the stars, with
 * its photos on one side and everything needed to buy it on the other. The
 * bar above them says which one you are at and takes you to any other.
 */

const tintOf = (slug: string) => {
  const editorial = editorialFor(slug);
  return (editorial ? { "--tint": editorial.tint } : {}) as React.CSSProperties;
};
/** Everything here is a hoodie, so its name goes without the word. */
const nameOf = (product: Product) =>
  productTitle(product.name).replace(/\s+Hoodie$/i, "");

/** To a hoodie's own part of the page, carrying keyboard focus along. */
function goToPiece(event: React.MouseEvent, slug: string) {
  const piece = document.getElementById(slug);
  if (!piece || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  piece.scrollIntoView({
    behavior: still ? "auto" : "smooth",
    block: "start",
  });
  piece
    .querySelector<HTMLElement>(".piece-name a")
    ?.focus({ preventScroll: true });
}

export function PieceBar({ products }: { products: readonly Product[] }) {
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
    for (const { slug } of products) {
      const piece = document.getElementById(slug);
      if (piece) observer.observe(piece);
    }
    return () => observer.disconnect();
  }, [products]);
  return (
    <nav className="piece-bar" aria-label="Hoodies">
      {products.map((product) => {
        const editorial = editorialFor(product.slug);
        return (
          <a
            key={product.id}
            href={`#${product.slug}`}
            aria-current={current === product.slug ? "true" : undefined}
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
              loading="lazy"
              decoding="async"
            />
            <span>{nameOf(product)}</span>
          </a>
        );
      })}
    </nav>
  );
}

/** Things cut out of the hoodie's own print, drifting past behind the photo. */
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

type View = { label: string; src: string; thumb: string; print?: boolean };

/** What there is to see of a hoodie in a colour: only what was photographed. */
function viewsOf(product: Product, colour: string): View[] {
  const editorial = editorialFor(product.slug);
  const worn = modelSetFor(product.slug);
  const hanging = studioPhoto(product.slug, colour);
  const views: View[] = [];
  if (worn?.colour === colour)
    views.push({
      label: "Worn, from the back",
      src: worn.back,
      thumb: photoAt(worn.back, 480),
    });
  views.push({
    label: "The hoodie",
    src: hanging || product.imageUrl,
    thumb: hanging ? studioThumb(product.slug, colour) : product.imageUrl,
  });
  if (worn?.colour === colour)
    worn.fronts.slice(0, 2).forEach((src, index) =>
      views.push({
        label: index ? "Worn, another front" : "Worn, from the front",
        src,
        thumb: photoAt(src, 480),
      }),
    );
  if (editorial)
    views.push({
      label: "The print",
      src: editorial.artwork,
      thumb: psychedelicThumb(editorial.artwork),
      print: true,
    });
  return views;
}

const SIZES = "(max-width: 759px) 100vw, 46vw";

export function Piece({ product }: { product: Product }) {
  const id = useId();
  const editorial = editorialFor(product.slug);
  const [colour, setColour] = useState(
    () => leadColour(product) ?? product.colors[0]?.name ?? "",
  );
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const photo = useRef<HTMLImageElement | null>(null);
  const morph = useMorphLink();
  const href = `/shop/${product.slug}`;
  const views = viewsOf(product, colour);
  const view = views[at] ?? views[0]!;
  const size = sizeHeld(product, colour, picked);
  const name = nameOf(product);
  const go = {
    to: href,
    state: { colour },
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) =>
      morph(event, href, { colour }),
    onPointerEnter: () => void preloadProductPage(),
  };
  return (
    <article
      id={product.slug}
      className="piece"
      aria-labelledby={`${id}-name`}
      style={tintOf(product.slug)}
    >
      <div className="piece-media">
        <Pops slug={product.slug} />
        {/* The name is the one tab stop; the photo repeats it for pointers. */}
        <Link
          className="piece-photo"
          {...go}
          tabIndex={-1}
          aria-hidden="true"
          data-morph-source=""
        >
          <span
            key={view.src}
            className={
              view.print ? "piece-frame piece-frame--print" : "piece-frame"
            }
          >
            <Picture src={view.src} sizes={SIZES}>
              <img
                ref={photo}
                src={view.src}
                srcSet={photoSrcSet(view.src)}
                sizes={SIZES}
                alt=""
                width={880}
                height={1100}
                loading="lazy"
                decoding="async"
              />
            </Picture>
          </span>
          {!colourInStock(product, colour) && (
            <span className="card-flag">Sold out in {colour}</span>
          )}
        </Link>
        <div
          className="piece-views"
          role="group"
          aria-label={`Photos of ${name}`}
        >
          {views.map((item, index) => (
            <button
              key={item.src}
              type="button"
              aria-pressed={index === at}
              title={item.label}
              onClick={() => setAt(index)}
            >
              <img
                src={item.thumb}
                alt=""
                width={120}
                height={150}
                loading="lazy"
                decoding="async"
              />
              <span className="visually-hidden">{item.label}</span>
            </button>
          ))}
        </div>
        {views.some((item) => isModelPhoto(item.src)) && (
          <p className="piece-note">
            Model photos are AI-generated. The print is the real artwork.
          </p>
        )}
      </div>

      <div className="piece-copy">
        <h2 id={`${id}-name`} className="piece-name">
          <Link {...go}>{name}</Link>
        </h2>
        {editorial?.line && (
          <p className="piece-line">
            <span className="visually-hidden">Printed on the hoodie: </span>“
            {editorial.line}”
          </p>
        )}
        <Price
          className="piece-price"
          amount={unitPrice(product)}
          currency={product.currency}
          compareAt={product.salePrice ? product.price : undefined}
        />
        <Choices
          id={id}
          product={product}
          colour={colour}
          size={size}
          error={error}
          onColour={(next) => {
            setColour(next);
            setAt(0);
            setError("");
          }}
          onSize={(next) => {
            setPicked(next);
            setError("");
          }}
          onAdd={() => {
            const problem = addPiece(product, colour, size, photo.current);
            setError(problem ? problemText(problem) : "");
          }}
        />
        <p className="piece-links">
          <Link className="link" {...go}>
            See this hoodie<span className="visually-hidden">: {name}</span>
          </Link>
          {editorial && worldOf(product.slug) && (
            <Link className="link" to={`${href}#world`} state={{ colour }}>
              Enter its world
              <span className="visually-hidden">: {editorial.world}</span>
            </Link>
          )}
        </p>
      </div>
    </article>
  );
}
