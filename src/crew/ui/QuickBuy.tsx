import { useId, useState } from "react";
import type { Product } from "../../domain/product";
import { addPiece } from "../lib/addPiece";
import { colourInStock, sortSizes, stockFor } from "../lib/catalog";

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
  swatches = true,
  labels = false,
  children,
}: {
  product: Product;
  colour: string | undefined;
  onColour: (colour: string) => void;
  /** The photo the added piece flies to the cart from. */
  photo: () => HTMLImageElement | null | undefined;
  /** Show the colour choice; tight cards leave it to the product's lead colour. */
  swatches?: boolean;
  /** Name the choices on screen (and the colour chosen), where there is room. */
  labels?: boolean;
  /** Extra actions beside Add to cart (the View link). */
  children?: React.ReactNode;
}) {
  const name = useId();
  const [size, setSize] = useState("");
  const [error, setError] = useState("");
  const sizes = sortSizes(product.sizes);

  const addToCart = () => {
    const problem = addPiece(product, colour, size, photo());
    setError(
      problem === "no-size"
        ? "Choose a size first."
        : problem === "sold-out"
          ? "That size is sold out in this colour."
          : "",
    );
  };

  return (
    <div className="quick">
      {swatches && product.colors.length > 0 && (
        <fieldset className="quick-options">
          <legend className={labels ? "quick-legend" : "visually-hidden"}>
            Colour
            {labels && colour && <span> {colour}</span>}
          </legend>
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
          <legend className={labels ? "quick-legend" : "visually-hidden"}>
            Size
            {labels && size && <span> {size}</span>}
          </legend>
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
        {/* Disk yellow is the one light: the button lights up once a size
            makes it a real action. Until then it is a quiet line button. */}
        <button
          type="button"
          className={`btn ${size ? "btn--light" : "btn--line"} quick-add`}
          onClick={addToCart}
        >
          Add to cart
        </button>
        {children}
      </div>
    </div>
  );
}
