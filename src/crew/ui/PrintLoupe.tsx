import { useRef } from "react";
import type { Editorial } from "../data/editorial";
import { worldOf } from "../world/scene";
import "../styles/drop.css";

/** How much closer the glass brings the print. */
const ZOOM = 2.4;

/**
 * A print, whole, with a printer's loupe on it. Point (or drag a finger)
 * anywhere to look closer. The glass shows the full-size print file, so what
 * it enlarges is real detail. It rests on the picture's middle, so nobody
 * has to find it to see it; the picture itself is described once.
 */
export function PrintLoupe({ editorial }: { editorial: Editorial }) {
  const plate = useRef<HTMLDivElement | null>(null);
  const world = worldOf(editorial.slug);
  const look = (event: React.PointerEvent) => {
    const box = plate.current?.getBoundingClientRect();
    if (!plate.current || !box?.width) return;
    const at = (value: number) => Math.min(1, Math.max(0, value)).toFixed(4);
    plate.current.style.setProperty(
      "--lx",
      at((event.clientX - box.left) / box.width),
    );
    plate.current.style.setProperty(
      "--ly",
      at((event.clientY - box.top) / box.height),
    );
  };
  return (
    <figure className="loupe">
      <div
        ref={plate}
        className="loupe-plate"
        style={{ "--zoom": ZOOM } as React.CSSProperties}
        onPointerMove={look}
        onPointerDown={look}
      >
        <img
          src={editorial.artwork}
          alt={`${editorial.title}, the whole back print`}
          width={664}
          height={900}
          loading="lazy"
          decoding="async"
        />
        <span className="loupe-glass" aria-hidden="true">
          <img
            src={
              world ? `/images/worlds/${world}-print.webp` : editorial.artwork
            }
            alt=""
            loading="lazy"
            decoding="async"
          />
        </span>
      </div>
      <figcaption>{editorial.title}, as printed on the back</figcaption>
    </figure>
  );
}
