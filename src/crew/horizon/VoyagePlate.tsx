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
    </article>
  );
});
