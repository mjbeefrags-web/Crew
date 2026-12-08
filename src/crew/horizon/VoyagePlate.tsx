import { forwardRef, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Product } from "../../domain/product";
import { trackEvent } from "../../lib/insights";
import { useCommerceStore } from "../../state/commerceStore";
import { hasBakedLabel, photoFor, productTitle, type Editorial } from "../data/editorial";
import { colourInStock, sortSizes, stockFor, unitPrice, variantFor } from "../lib/catalog";
import { flyToCart, lineKey } from "../lib/flight";
import { useCrewUi } from "../state/ui";
import { Price } from "../ui/Price";
import { leadColour } from "../ui/ProductCard";
import { holeOnScreen, plunge } from "./plunge";

/**
 * A piece as it comes out of the black hole: the shop's plate in small, with
 * everything needed to buy it right there (colour, size, add to cart) and a
 * way through to its page. Going to the page falls into the hole first.
 */
export const VoyagePlate = forwardRef<HTMLElement, { editorial: Editorial; product?: Product }>(function VoyagePlate(
  { editorial, product },
  ref,
) {
  const navigate = useNavigate();
  const add = useCommerceStore((state) => state.addCartLine);
  const openCart = useCrewUi((state) => state.openCart);
  const titleId = useId();
  const [colour, setColour] = useState<string | undefined>(() => (product ? leadColour(product) : undefined));
  const [size, setSize] = useState("");
  const [error, setError] = useState("");

  const title = product ? productTitle(product.name) : editorial.title;
  const href = `/shop/${editorial.slug}`;
  const activeColour = colour ?? (product ? leadColour(product) : undefined);
  const photo = product ? photoFor(editorial.slug, activeColour ?? "Black", product.imageUrl) : editorial.artwork;
  const sizes = product ? sortSizes(product.sizes) : [];

  // Into the hole, then onto the page.
  const enter = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const plate = event.currentTarget.closest<HTMLElement>(".voyage-plate");
    const x = holeOnScreen.x || innerWidth / 2;
    const y = holeOnScreen.y || innerHeight / 2;
    plunge(plate, { x, y }, () => navigate(href, { state: activeColour ? { colour: activeColour } : undefined }));
  };

  const addToCart = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!product) return;
    if (!size) {
      setError("Choose a size first.");
      return;
    }
    if (stockFor(product, activeColour, size) === 0) {
      setError("That size is sold out in this colour.");
      return;
    }
    setError("");
    const sku = variantFor(product, activeColour, size)?.sku;
    add({ productId: product.id, size, color: activeColour ?? product.color, quantity: 1, sku });
    trackEvent("add_to_bag", { productId: product.id, productSlug: product.slug, sku });
    const image = event.currentTarget.closest(".voyage-plate")?.querySelector<HTMLImageElement>(".voyage-plate-photo img");
    flyToCart(image, lineKey(product.id, activeColour ?? product.color, size));
    openCart();
  };

  return (
    <article
      ref={ref}
      className="voyage-plate"
      aria-labelledby={titleId}
      style={{ "--tint": editorial.tint } as React.CSSProperties}
    >
      <Link className="voyage-plate-photo" to={href} tabIndex={-1} aria-hidden="true" onClick={enter}>
        <img
          className={hasBakedLabel(photo) ? "photo--crop-label" : undefined}
          src={photo}
          alt=""
          width={800}
          height={1000}
          loading="lazy"
          decoding="async"
        />
      </Link>
      <div className="voyage-plate-copy">
        <p className="voyage-plate-world">{editorial.world}</p>
        <h3 id={titleId} className="voyage-plate-title">
          <Link to={href} onClick={enter}>
            {title}
          </Link>
        </h3>
        {product?.description && <p className="voyage-plate-text">{product.description}</p>}
        {product ? (
          <>
            <Price
              className="voyage-plate-price"
              amount={unitPrice(product)}
              currency={product.currency}
              compareAt={product.salePrice ? product.price : undefined}
            />
            {product.colors.length > 0 && (
              <fieldset className="voyage-plate-options">
                <legend className="visually-hidden">Colour</legend>
                <div className="voyage-plate-swatches">
                  {product.colors.map((item) => {
                    const out = !colourInStock(product, item.name);
                    return (
                      <label key={item.name} className="voyage-swatch" title={item.name} data-out={out ? "" : undefined}>
                        <input
                          type="radio"
                          name={`${titleId}-colour`}
                          value={item.name}
                          checked={activeColour === item.name}
                          disabled={out}
                          onChange={() => {
                            setColour(item.name);
                            setError("");
                          }}
                        />
                        <span style={{ background: item.value }} />
                        <span className="visually-hidden">{item.name}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {sizes.length > 0 && (
              <fieldset className="voyage-plate-options">
                <legend className="visually-hidden">Size</legend>
                <div className="voyage-plate-sizes">
                  {sizes.map((value) => {
                    const out = stockFor(product, activeColour, value) === 0;
                    return (
                      <label key={value} className="voyage-size" data-out={out ? "" : undefined}>
                        <input
                          type="radio"
                          name={`${titleId}-size`}
                          value={value}
                          checked={size === value}
                          disabled={out}
                          onChange={() => {
                            setSize(value);
                            setError("");
                          }}
                        />
                        <span>{value}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {error && (
              <p className="voyage-plate-error" role="alert">
                {error}
              </p>
            )}
            <div className="voyage-plate-actions">
              <button type="button" className="btn btn--light voyage-plate-add" onClick={addToCart}>
                Add to cart
              </button>
              <Link className="btn btn--line voyage-plate-view" to={href} onClick={enter}>
                View
                <span className="visually-hidden"> {title}</span>
              </Link>
            </div>
          </>
        ) : (
          <span className="price price--pending" aria-hidden="true" />
        )}
      </div>
    </article>
  );
});
