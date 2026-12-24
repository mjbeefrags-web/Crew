import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Product } from "../../domain/product";
import { useSeo } from "../../lib/useSeo";
import {
  editorials,
  hasBakedLabel,
  photoFor,
  photoSrcSet,
  type Editorial,
} from "../data/editorial";
import { thing, THINGS } from "../data/things";
import { colourInStock, unitPrice, useAllProducts } from "../lib/catalog";
import { preloadProductPage, useMorphLink } from "../lib/morph";
import { Price } from "../ui/Price";
import { leadColour } from "../ui/ProductCard";
import { worldOf } from "../world/laws";
import { Picture } from "../ui/Picture";
import "../styles/looks.css";

type Look = { editorial: Editorial; product?: Product };

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The lineup: all five pieces stand in a ring, seen from inside its near
 * edge. Picking one turns the ring until that piece is in front, with things
 * out of its print round it, and the panel below says which look it is
 * ("Look 02 / 05"), what it costs and where to go next. On phones the ring is
 * a row that swipes. Each look has its own address (/looks/:slug), changed in
 * place so Back leaves the lineup rather than walking through every look you
 * tried.
 *
 * Today the figures are the product photos. When on-model photography
 * arrives, only the image sources change.
 */
export function LooksPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const morph = useMorphLink();
  const products = useAllProducts().data ?? [];
  const looks: Look[] = editorials.map((editorial) => ({
    editorial,
    product: products.find((item) => item.slug === editorial.slug),
  }));
  const found = looks.findIndex((look) => look.editorial.slug === slug);
  const at = found >= 0 ? found : 0;
  const [colours, setColours] = useState<Record<string, string>>({});
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const current = looks[at];
  const { editorial, product } = current;
  const colourOf = (look: Look) =>
    colours[look.editorial.slug] ??
    (look.product ? leadColour(look.product) : "Black") ??
    "Black";
  const colour = colourOf(current);
  const href = `/shop/${editorial.slug}`;
  const worldId = worldOf(editorial.slug);
  // Where each stands in the ring: 0 in front, then one and two to each side.
  const placeOf = (index: number) => {
    const half = Math.floor(looks.length / 2);
    return ((index - at + looks.length + half) % looks.length) - half;
  };

  useSeo({
    title: "The lineup",
    description:
      "All five CREW Psychedelic Minds hoodies side by side. Pick one to see it up close.",
    path: "/looks",
    image: editorials[0]?.artwork,
  });

  // An unknown look falls back to the first, under the plain address.
  useEffect(() => {
    if (slug && found < 0) navigate("/looks", { replace: true });
  }, [slug, found, navigate]);

  const go = (index: number) =>
    navigate(`/looks/${looks[index].editorial.slug}`, { replace: true });

  const select = (index: number, focus = false) => {
    const next = (index + looks.length) % looks.length;
    go(next);
    const button = buttons.current[next];
    if (focus) button?.focus({ preventScroll: true });
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)")
      .matches;
    button?.scrollIntoView?.({
      inline: "center",
      block: "nearest",
      behavior: smooth ? "smooth" : "auto",
    });
  };

  // On phones the row swipes: whichever look settles in the middle is chosen.
  const row = useRef<HTMLOListElement | null>(null);
  const atRef = useRef(at);
  atRef.current = at;
  useEffect(() => {
    const element = row.current;
    if (!element) return undefined;
    let timer = 0;
    const settle = () => {
      if (element.scrollWidth <= element.clientWidth + 1) return;
      const middle =
        element.getBoundingClientRect().left + element.clientWidth / 2;
      let nearest = atRef.current;
      let distance = Number.POSITIVE_INFINITY;
      Array.from(element.children).forEach((child, index) => {
        const box = child.getBoundingClientRect();
        const gap = Math.abs(box.left + box.width / 2 - middle);
        if (gap < distance) {
          distance = gap;
          nearest = index;
        }
      });
      if (nearest !== atRef.current) go(nearest);
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 140);
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      element.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
    // go only reads stable values; the row mounts once.
  }, []);

  // Arriving on a phone with a look in the address, bring it to the middle.
  useEffect(() => {
    const button = buttons.current[atRef.current];
    const element = row.current;
    if (!button || !element || element.scrollWidth <= element.clientWidth + 1)
      return;
    const box = button.getBoundingClientRect();
    const frame = element.getBoundingClientRect();
    element.scrollLeft +=
      box.left - frame.left - (element.clientWidth - box.width) / 2;
  }, []);

  const onKey = (event: KeyboardEvent<HTMLOListElement>) => {
    if (event.key === "ArrowRight") select(at + 1, true);
    else if (event.key === "ArrowLeft") select(at - 1, true);
    else return;
    event.preventDefault();
  };

  return (
    <article
      className="looks"
      aria-labelledby="looks-title"
      style={{ "--tint": editorial.tint } as CSSProperties}
    >
      <header className="looks-head">
        <h1 id="looks-title">The lineup</h1>
        <p>All five pieces, side by side. Pick one to bring it to the front.</p>
      </header>

      <ol className="looks-row" aria-label="Looks" onKeyDown={onKey} ref={row}>
        {looks.map((look, index) => {
          const chosen = index === at;
          const photo = photoFor(
            look.editorial.slug,
            colourOf(look),
            look.product?.imageUrl ?? "",
          );
          return (
            <li
              key={look.editorial.slug}
              data-chosen={chosen ? "" : undefined}
              data-place={placeOf(index)}
            >
              {chosen && worldId && (
                <span className="look-things" aria-hidden="true">
                  {THINGS[worldId].slice(0, 3).map((name) => (
                    <img
                      key={name}
                      src={thing(name)}
                      alt=""
                      width={160}
                      height={160}
                      decoding="async"
                    />
                  ))}
                </span>
              )}
              <button
                ref={(element) => {
                  buttons.current[index] = element;
                }}
                type="button"
                className="look"
                aria-current={chosen ? "true" : undefined}
                tabIndex={chosen ? 0 : -1}
                onClick={() => select(index)}
                onPointerEnter={() => void preloadProductPage()}
              >
                <span
                  className="look-frame"
                  data-morph-source={chosen ? "" : undefined}
                >
                  {photo && (
                    <Picture src={photo} sizes="(max-width: 759px) 70vw, 30vw">
                      <img
                        className={
                          hasBakedLabel(photo) ? "photo--crop-label" : undefined
                        }
                        src={photo}
                        srcSet={photoSrcSet(photo)}
                        sizes="(max-width: 759px) 70vw, 30vw"
                        alt=""
                        width={800}
                        height={1000}
                        loading={index < 3 ? "eager" : "lazy"}
                        decoding="async"
                      />
                    </Picture>
                  )}
                </span>
                <span className="look-label">
                  <span className="look-num">{pad(index + 1)}</span>{" "}
                  {look.editorial.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <section
        className="looks-panel"
        aria-label={`Look ${at + 1} of ${looks.length}`}
      >
        <p className="looks-count" aria-live="polite">
          <span className="visually-hidden">
            Showing look {at + 1} of {looks.length}: {editorial.title}
          </span>
          <span aria-hidden="true">
            Look <span className="looks-num">{pad(at + 1)}</span> /{" "}
            {pad(looks.length)}
          </span>
        </p>
        <div className="looks-info">
          <Link className="link looks-world" to={`${href}#world`}>
            Enter {editorial.world}
          </Link>
          <h2 className="looks-title">{editorial.title}</h2>
          {product && (
            <Price
              className="looks-price"
              amount={unitPrice(product)}
              currency={product.currency}
              compareAt={product.salePrice ? product.price : undefined}
            />
          )}
        </div>
        {product && product.colors.length > 0 && (
          <fieldset className="looks-colours">
            <legend>
              Colour <span>{colour}</span>
            </legend>
            <div className="opt-colours">
              {product.colors.map((item) => {
                const available = colourInStock(product, item.name);
                return (
                  <label key={item.name} className="colour" title={item.name}>
                    <input
                      type="radio"
                      name="look-colour"
                      value={item.name}
                      checked={colour === item.name}
                      onChange={() =>
                        setColours((all) => ({
                          ...all,
                          [editorial.slug]: item.name,
                        }))
                      }
                    />
                    <i
                      style={{ background: item.value }}
                      data-out={available ? undefined : ""}
                    />
                    <span className="visually-hidden">
                      {item.name}
                      {available ? "" : ", sold out"}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <div className="looks-actions">
          <button
            type="button"
            className="btn btn--line looks-step"
            onClick={() => select(at - 1)}
          >
            <span aria-hidden="true">←</span>
            <span className="visually-hidden">Previous look</span>
          </button>
          <Link
            className="btn btn--light"
            to={href}
            state={{ colour }}
            onClick={(event) => morph(event, href, { colour })}
            onFocus={() => void preloadProductPage()}
          >
            View {editorial.title}
          </Link>
          <button
            type="button"
            className="btn btn--line looks-step"
            onClick={() => select(at + 1)}
          >
            <span aria-hidden="true">→</span>
            <span className="visually-hidden">Next look</span>
          </button>
        </div>
      </section>
    </article>
  );
}
