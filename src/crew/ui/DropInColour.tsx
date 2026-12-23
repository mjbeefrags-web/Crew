import { useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  editorials,
  photoSrcSet,
  studioPhoto,
  type Editorial,
} from "../data/editorial";
import { useAllProducts } from "../lib/catalog";
import { preloadProductPage } from "../lib/morph";
import "../styles/drop.css";

const SIZES = "(max-width: 759px) 44vw, 19vw";

/**
 * One hoodie of the row. A new colour rises through it from the hem, the way
 * dye climbs cloth, once its photo has arrived; the old photo stays until
 * then, so the row never flashes empty.
 */
function DyedPhoto({ editorial, colour }: Dyed) {
  const src = studioPhoto(editorial.slug, colour);
  const [shown, setShown] = useState(src);
  const [ready, setReady] = useState("");
  const settle = () => setShown(src);
  const photo = (url: string) => ({
    src: url,
    srcSet: photoSrcSet(url),
    sizes: SIZES,
    alt: "",
    width: 1200,
    height: 1500,
    decoding: "async" as const,
  });
  return (
    <span className="hue-photo">
      <img {...photo(shown)} loading="lazy" />
      {src !== shown && (
        <img
          key={src}
          {...photo(src)}
          className="hue-dye"
          data-ready={ready === src ? "" : undefined}
          onLoad={() => {
            setReady(src);
            if (matchMedia("(prefers-reduced-motion: reduce)").matches)
              settle();
          }}
          onAnimationEnd={settle}
        />
      )}
    </span>
  );
}
type Dyed = { editorial: Editorial; colour: string };

/**
 * The whole drop in one colour: pick it once and all five hoodies change
 * together. Each opens its piece already in that colour. The photos are the
 * supplied studio set, never the AI model shots, so all five hang alike.
 */
export function DropInColour({
  title,
  level = 2,
  children,
}: {
  title: string;
  level?: 2 | 3;
  children?: React.ReactNode;
}) {
  const id = useId();
  const products = useAllProducts().data ?? [];
  const [picked, setPicked] = useState("Black");
  // Only colours the shop sells and every print has been photographed in.
  const colours = (products[0]?.colors ?? []).filter((colour) =>
    editorials.every(
      (item) => item.slug && studioPhoto(item.slug, colour.name),
    ),
  );
  const Title = `h${level}` as "h2" | "h3";
  return (
    <section className="hue" aria-labelledby={id}>
      <header className="hue-head">
        <Title id={id}>{title}</Title>
        <fieldset className="hue-colours">
          <legend>
            Colour <span>{picked}</span>
          </legend>
          <div className="quick-swatches">
            {colours.map((colour) => (
              <label
                key={colour.name}
                className="quick-swatch"
                title={colour.name}
              >
                <input
                  type="radio"
                  name={`${id}-colour`}
                  value={colour.name}
                  checked={picked === colour.name}
                  onChange={() => setPicked(colour.name)}
                />
                <span style={{ background: colour.value }} />
                <span className="visually-hidden">{colour.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </header>
      <ul className="hue-row">
        {editorials.map((editorial, index) => (
          <li
            key={editorial.slug}
            style={{ "--i": index } as React.CSSProperties}
          >
            <Link
              to={`/shop/${editorial.slug}`}
              state={{ colour: picked }}
              onPointerEnter={() => void preloadProductPage()}
            >
              <DyedPhoto editorial={editorial} colour={picked} />
              <span className="hue-name">{editorial.title}</span>
              <span className="visually-hidden">, {picked}</span>
            </Link>
          </li>
        ))}
      </ul>
      {children && <div className="hue-foot">{children}</div>}
    </section>
  );
}
