import { useId, useState } from "react";
import type { Product } from "../../domain/product";
import { trackEvent } from "../../lib/insights";
import { useCommerceStore } from "../../state/commerceStore";
import { colourInStock, sortSizes, stockFor, variantFor } from "../lib/catalog";
import { flyToCart, lineKey } from "../lib/flight";
import { useCrewUi } from "../state/ui";

/**
 * Buy a piece where you see it: colour, size, Add to cart. Used by the shop's
 * feature plates and by the plates that come out of the home page's black
 * hole, so the two are the same control.
 *
 * Colour is controlled by the parent (it also changes the photo); size and
 * the error live here. Without a size, Add to cart asks for one instead.
 */
export function QuickBuy({
  product,
  colour,
  onColour,
  photo,
  children,
}: {
  product: Product;
  colour: string | undefined;
  onColour: (colour: string) => void;
  /** The photo the added piece flies to the cart from. */
  photo: () => HTMLImageElement | null | undefined;
  /** Extra actions beside Add to cart (the View link). */
  children?: React.ReactNode;
}) {
  const add = useCommerceStore((state) => state.addCartLine);
  const openCart = useCrewUi((state) => state.openCart);
  const name = useId();
  const [size, setSize] = useState("");
  const [error, setError] = useState("");
  const sizes = sortSizes(product.sizes);

  const addToCart = () => {
    if (!size) {
      setError("Choose a size first.");
      return;
    }
    if (stockFor(product, colour, size) === 0) {
      setError("That size is sold out in this colour.");
      return;
    }
    setError("");
    const sku = variantFor(product, colour, size)?.sku;
    add({
      productId: product.id,
      size,
      color: colour ?? product.color,
      quantity: 1,
      sku,
    });
    trackEvent("add_to_bag", {
      productId: product.id,
      productSlug: product.slug,
      sku,
    });
    flyToCart(photo(), lineKey(product.id, colour ?? product.color, size));
    openCart();
  };

  return (
    <div className="quick">
      {product.colors.length > 0 && (
        <fieldset className="quick-options">
          <legend className="visually-hidden">Colour</legend>
          <div className="quick-swatches">
            {product.colors.map((item) => {
              const out = !colourInStock(product, item.name);
              return (
                <label
                  key={item.name}
                  className="quick-swatch"
                  title={item.name}
                  data-out={out ? "" : undefined}
                >
                  <input
                    type="radio"
                    name={`${name}-colour`}
                    value={item.name}
                    checked={colour === item.name}
                    disabled={out}
                    onChange={() => {
                      onColour(item.name);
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
        <fieldset className="quick-options">
          <legend className="visually-hidden">Size</legend>
          <div className="quick-sizes">
            {sizes.map((value) => {
              const out = stockFor(product, colour, value) === 0;
              return (
                <label
                  key={value}
                  className="quick-size"
                  data-out={out ? "" : undefined}
                >
                  <input
                    type="radio"
                    name={`${name}-size`}
                    value={value}
                    checked={size === value}
                    disabled={out}
                    onChange={() => {
                      setSize(value);
                      setError("");
                    }}
                  />
                  <span>{value}</span>
                  {out && <span className="visually-hidden">, sold out</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {error && (
        <p className="quick-error" role="alert">
          {error}
        </p>
      )}
      <div className="quick-actions">
        <button
          type="button"
          className="btn btn--light quick-add"
          onClick={addToCart}
        >
          Add to cart
        </button>
        {children}
      </div>
    </div>
  );
}
