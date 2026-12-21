import { forwardRef, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { preloadProductPage, useMorphLink } from "../lib/morph";
import type { Product } from "../../domain/product";
import {
  hasBakedLabel,
  photoFor,
  photoSrcSet,
  productTitle,
  type Editorial,
} from "../data/editorial";
import { unitPrice } from "../lib/catalog";
import { Price } from "../ui/Price";
import { leadColour } from "../ui/ProductCard";
import { QuickBuy } from "../ui/QuickBuy";
import { holeOnScreen, plunge, voyageChoice, voyageLastChoice } from "./plunge";
import { Picture } from "../ui/Picture";
import { worldOf } from "../world/scene";

/** Where each cut-out from the print settles round the card (% of the
 *  card), and how big it is (% of the card's width). The flight drives
 *  them out of the card's middle and back in (Voyage.tsx sets --out). */
const POPS = [
  { at: 0, x: -9, y: -16, size: 17, spin: -24 },
  { at: 20, x: 84, y: -20, size: 15, spin: 18 },
  { at: 40, x: -13, y: 62, size: 20, spin: 14 },
  { at: 60, x: 88, y: 70, size: 18, spin: -16 },
  { at: 80, x: 40, y: -24, size: 12, spin: 26 },
  { at: 100, x: 58, y: 96, size: 13, spin: -20 },
] as const;

/**
 * A piece as it comes out of the black hole: the product only (number,
 * photo, name, price, colour, size, add to cart, view); its world and line
 * are the caption beside it. Going to the page turns the plate's photo into
 * the page's photo (or, where that can't run, falls into the hole).
 */
export const VoyagePlate = forwardRef<
  HTMLElement,
  { editorial: Editorial; product?: Product }
>(function VoyagePlate({ editorial, product }, ref) {
  const navigate = useNavigate();
  const morph = useMorphLink();
  const plateRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const [colour, setColour] = useState<string | undefined>(() =>
    product ? leadColour(product) : undefined,
  );

  const title = product ? productTitle(product.name) : editorial.title;
  const href = `/shop/${editorial.slug}`;
  const activeColour = colour ?? (product ? leadColour(product) : undefined);
  const photo = product
    ? photoFor(editorial.slug, activeColour ?? "Black", product.imageUrl)
    : editorial.artwork;

  // Onto the page: the plate's photo turns into the page's photo (a View
  // Transition). Where that can't run (no support, reduced motion), the
  // plate falls into the hole instead, as before.
  const enter = (event: React.MouseEvent<HTMLAnchorElement>) => {
    morph(event, href, activeColour ? { colour: activeColour } : undefined);
    if (!event.defaultPrevented) fall(event);
  };
  const fall = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    const plate = event.currentTarget.closest<HTMLElement>(".voyage-plate");
    const x = holeOnScreen.x || innerWidth / 2;
    const y = holeOnScreen.y || innerHeight / 2;
    plunge(plate, { x, y }, () =>
      navigate(href, {
        state: activeColour ? { colour: activeColour } : undefined,
      }),
    );
  };

  const world = worldOf(editorial.slug);
  return (
    <article
      ref={(element) => {
        plateRef.current = element;
        if (typeof ref === "function") ref(element);
        else if (ref) ref.current = element;
      }}
      className="voyage-plate"
      aria-labelledby={titleId}
      style={{ "--tint": editorial.tint } as React.CSSProperties}
    >
      {world && (
        <span className="voyage-pops" aria-hidden="true">
          {POPS.map((pop) => (
            <span
              className="voyage-pop"
              key={pop.at}
              style={
                {
                  "--x": `${pop.x}%`,
                  "--y": `${pop.y}%`,
                  "--size": `${pop.size}%`,
                  "--spin": `${pop.spin}deg`,
                  // Back to the card's middle, in the pop's own widths.
                  "--in-x": `${((50 - pop.x - pop.size / 2) / pop.size) * 100}%`,
                  "--in-y": `${((50 - pop.y) / pop.size) * 55}%`,
                } as React.CSSProperties
              }
            >
              <img
                src={`/images/pops/${world}.webp`}
                style={{ objectPosition: `${pop.at}% 0` }}
                alt=""
                width={224}
                height={224}
                loading="lazy"
                fetchPriority="low"
                decoding="async"
              />
            </span>
          ))}
        </span>
      )}
      <div className="voyage-plate-card">
        <Link
          className="voyage-plate-photo"
          to={href}
          tabIndex={-1}
          aria-hidden="true"
          onClick={enter}
          onPointerEnter={() => void preloadProductPage()}
          data-morph-source=""
        >
          <Picture src={photo} sizes="(max-width: 759px) 45vw, 260px">
            <img
              className={hasBakedLabel(photo) ? "photo--crop-label" : undefined}
              src={photo}
              srcSet={photoSrcSet(photo)}
              sizes="(max-width: 759px) 45vw, 260px"
              alt=""
              width={800}
              height={1000}
              loading="lazy"
              decoding="async"
            />
          </Picture>
          <span className="voyage-plate-no">
            {editorial.slug.match(/^mind-(\d+)/)?.[1] ?? ""}
          </span>
        </Link>
        <div className="voyage-plate-copy">
          <h3 id={titleId} className="voyage-plate-title">
            <Link to={href} onClick={enter}>
              {title}
            </Link>
          </h3>
          {product ? (
            <>
              <Price
                className="voyage-plate-price"
                amount={unitPrice(product)}
                currency={product.currency}
                compareAt={product.salePrice ? product.price : undefined}
              />
              <QuickBuy
                product={product}
                colour={activeColour}
                onColour={(next) => {
                  setColour(next);
                  voyageChoice.set(editorial.slug, next);
                  voyageLastChoice.slug = editorial.slug;
                }}
                photo={() =>
                  plateRef.current?.querySelector<HTMLImageElement>(
                    ".voyage-plate-photo img",
                  )
                }
              >
                <Link
                  className="btn btn--line voyage-plate-view"
                  to={href}
                  onClick={enter}
                  onPointerEnter={() => void preloadProductPage()}
                  onFocus={() => void preloadProductPage()}
                >
                  <span className="voyage-plate-view-label">
                    View<span className="voyage-plate-view-more"> piece</span>
                  </span>
                  <span className="visually-hidden">: {title}</span>
                </Link>
              </QuickBuy>
            </>
          ) : (
            <span className="price price--pending" aria-hidden="true" />
          )}
        </div>
        {/* Disk light the plate condenses out of, and dissolves back into on
          its way into the hole. Driven by the flight; idle otherwise. */}
        <span className="voyage-plate-light" aria-hidden="true" />
      </div>
    </article>
  );
});
