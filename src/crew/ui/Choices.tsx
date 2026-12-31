import { Link } from "react-router-dom";
import type { Product } from "../../domain/product";
import { studioThumb } from "../data/editorial";
import { colourInStock, sortSizes, stockFor, unitPrice } from "../lib/catalog";
import { deliveryMinor } from "../lib/delivery";
import { FACTS } from "../lib/facts";

/** What to say when a hoodie could not go in the cart (lib/addPiece). */
export const problemText = (problem: "no-size" | "sold-out") =>
  problem === "no-size"
    ? "Choose a size first."
    : "That size is sold out in this colour.";

/** A size chosen earlier, if this one still has it in this colour. */
export const sizeHeld = (product: Product, colour: string, picked: string) =>
  product.sizes.includes(picked) && stockFor(product, colour, picked) !== 0
    ? picked
    : "";

/**
 * Colour, size, Add to cart: the same three steps on the Shop's rail and in
 * every hoodie's own part of the page. Colours are photos of this very hoodie.
 */
export function Choices({
  id,
  product,
  colours = product.colors,
  colour,
  size,
  error,
  onColour,
  onSize,
  onAdd,
}: {
  id: string;
  product: Product;
  colours?: Product["colors"];
  colour: string;
  size: string;
  error: string;
  onColour: (colour: string) => void;
  onSize: (size: string) => void;
  onAdd: () => void;
}) {
  const soldOut = !colourInStock(product, colour);
  const delivery = deliveryMinor(
    Math.round(unitPrice(product) * 100),
    "standard",
  );
  return (
    <>
      <fieldset className="rack-choice">
        <legend>
          Colour <span>{colour}</span>
        </legend>
        <div className="rack-colours">
          {colours.map((item) => {
            const thumb = studioThumb(product.slug, item.name);
            const open = colourInStock(product, item.name);
            return (
              <label key={item.name} title={item.name}>
                <input
                  type="radio"
                  name={`${id}-colour`}
                  value={item.name}
                  checked={item.name === colour}
                  onChange={() => onColour(item.name)}
                />
                <i
                  style={{ background: item.value }}
                  data-out={open ? undefined : ""}
                >
                  {thumb && (
                    <img
                      src={thumb}
                      alt=""
                      width={120}
                      height={150}
                      loading="lazy"
                    />
                  )}
                </i>
                <span className="visually-hidden">
                  {item.name}
                  {open ? "" : ", sold out"}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset
        className="rack-choice"
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <legend>
          Size <span>{size}</span>
          {!FACTS.measurements && (
            <Link className="link rack-sizing" to="/contact">
              Ask about sizing
            </Link>
          )}
        </legend>
        <div className="rack-sizes">
          {sortSizes(product.sizes).map((value) => {
            const out = stockFor(product, colour, value) === 0;
            return (
              <label key={value} data-out={out ? "" : undefined}>
                <input
                  type="radio"
                  name={`${id}-size`}
                  value={value}
                  checked={size === value}
                  disabled={out}
                  onChange={() => onSize(value)}
                />
                <span>{value}</span>
                {out && <span className="visually-hidden">, sold out</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="rack-add">
        {soldOut ? (
          <p className="rack-out">
            <strong>Sold out in {colour}.</strong> Pick another colour.
          </p>
        ) : (
          <button type="button" className="btn btn--light" onClick={onAdd}>
            Add to cart
          </button>
        )}
        <p id={`${id}-error`} className="rack-error" role="alert">
          {error}
        </p>
        {!error && (
          <p className="rack-delivery">
            {delivery === 0 ? "Free delivery" : "Delivery"} in{" "}
            {FACTS.deliveryCountry}. Pay in cash when it arrives.
          </p>
        )}
      </div>
    </>
  );
}
