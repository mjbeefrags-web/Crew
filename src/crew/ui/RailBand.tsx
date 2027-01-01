import { Link } from "react-router-dom";
import type { Product } from "../../domain/product";
import { editorials } from "../data/editorial";
import { unitPrice } from "../lib/catalog";
import { shipsFree } from "../lib/delivery";
import { FACTS } from "../lib/facts";
import "../styles/band.css";

/** The hoodies in the picture, left to right (scripts/rail-rows.mjs). */
const HANGING = [
  "mind-01-deep-red",
  "mind-02-black",
  "mind-03-petrol-blue",
  "mind-04-white",
  "mind-05-chocolate-brown",
];

/**
 * A look into the Shop from Home: five of the hoodies on its rail, in its
 * room. One prepared picture, so the black hole stays the only thing on the
 * page that is drawn live. Each hoodie opens the Shop with that one in front.
 */
export function RailBand({ products }: { products: readonly Product[] }) {
  // Said only once the catalogue has answered and one piece ships free.
  const free = shipsFree(products.map(unitPrice));
  return (
    <section className="band" aria-labelledby="band-title">
      <div className="band-scroll">
        <div className="band-picture">
          <img
            src="/images/rail/band-1400.webp"
            srcSet="/images/rail/band-1400.webp 1400w, /images/rail/band-2240.webp 2240w"
            sizes="(max-width: 1000px) 1000px, 100vw"
            alt=""
            width={2240}
            height={800}
            loading="lazy"
            decoding="async"
          />
          <ul>
            {editorials.slice(0, HANGING.length).map((editorial, index) => (
              <li key={editorial.slug}>
                <Link to={`/shop?hoodie=${HANGING[index]}`}>
                  {editorial.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="band-foot">
        <div>
          <h2 id="band-title">Every print, in every colour</h2>
          {/* Holds its line from the start, so nothing below it moves. */}
          <p>
            {free
              ? `Free delivery in ${FACTS.deliveryCountry}. Pay in cash when it arrives.`
              : "\u00a0"}
          </p>
        </div>
        <Link className="btn btn--line" to="/shop">
          See the whole rail
        </Link>
      </div>
    </section>
  );
}
