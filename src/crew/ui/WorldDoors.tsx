import { Link } from "react-router-dom";
import { psychedelicThumb } from "../../data/psychedelic";
import { editorials } from "../data/editorial";
import { preloadProductPage } from "../lib/morph";
import "../styles/doors.css";

/**
 * Round doors into the prints' worlds: each shows its print through a hole
 * and opens straight into the world. With `yours`, the ones a customer has
 * ordered are lit and the rest wait in the dark (all of them still open).
 */
export function WorldDoors({
  only,
  yours,
}: {
  /** Just these pieces' doors; all five when left out. */
  only?: readonly string[];
  yours?: readonly string[];
}) {
  const doors = editorials.filter(({ slug }) => !only || only.includes(slug));
  return (
    <ul className="doors">
      {doors.map(({ slug, title, world, artwork, tint }) => {
        const mine = yours?.includes(slug);
        return (
          <li key={slug} style={{ "--tint": tint } as React.CSSProperties}>
            <Link
              className="door"
              to={`/shop/${slug}#world`}
              data-dark={yours && !mine ? "" : undefined}
              onPointerEnter={() => void preloadProductPage()}
              onFocus={() => void preloadProductPage()}
            >
              <span className="door-hole">
                <img
                  src={psychedelicThumb(artwork)}
                  alt=""
                  width={240}
                  height={320}
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <span className="door-name">
                <span className="visually-hidden">Enter </span>
                {world}
              </span>
              <span className="door-note">
                {mine ? "Yours" : title}
                {mine && <span className="visually-hidden">: {title}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
