import type { CSSProperties } from "react";
import { SacredRing } from "./SacredRing";
import { SacredSigil } from "./SacredSigil";

/** One old-cosmos planet, riding a plain rotating world ring. */
function OrbitPlanet({
  kind,
  size,
}: {
  kind:
    | "mercury"
    | "venus"
    | "earth"
    | "mars"
    | "jupiter"
    | "saturn"
    | "uranus"
    | "neptune";
  size: string;
}) {
  return (
    <span
      className={`v2-geo-planet v2-solar-planet--${kind}`}
      style={{ "--geo-size": size } as CSSProperties}
    >
      {kind === "earth" && (
        <span className="v2-geo-moon-orbit" aria-hidden="true">
          <i className="v2-geo-moon" />
        </span>
      )}
    </span>
  );
}

/**
 * The shop's living background: sacred geometry held in tilted orbits.
 *
 * No artwork plate, no eye. Three sigil planes, three wireframe solids and
 * the old cosmos (Earth, Saturn, Jupiter, Mars, Neptune) turn in CSS 3D on
 * rings that drift at different speeds. Transform-only, one composited layer,
 * and completely still for reduced motion.
 */
export function V2GeometryOrbits() {
  return (
    <div className="v2-geo-orbits" aria-hidden="true" data-motion-scope>
      <span className="v2-geo-stars" />
      <span className="v2-geo-glow v2-geo-glow--a" />
      <span className="v2-geo-glow v2-geo-glow--b" />

      <span className="v2-geo-ring v2-geo-ring--1" />
      <span className="v2-geo-ring v2-geo-ring--2" />
      <span className="v2-geo-ring v2-geo-ring--3" />

      {/* The old cosmos on its own plain-world rings: rotating in the plane,
          so every body stays a true sphere instead of flattening onto a tilted
          orbital disc. */}
      <span className="v2-geo-worlds" aria-hidden="true">
        <span
          className="v2-geo-world-orbit v2-geo-world-orbit--a"
          style={{ "--geo-delay": "-20s" } as CSSProperties}
        >
          <OrbitPlanet kind="earth" size="9vmin" />
        </span>
        <span
          className="v2-geo-world-orbit v2-geo-world-orbit--b"
          style={{ "--geo-delay": "-52s" } as CSSProperties}
        >
          <OrbitPlanet kind="mars" size="5.6vmin" />
        </span>
        <span
          className="v2-geo-world-orbit v2-geo-world-orbit--c"
          style={{ "--geo-delay": "-18s" } as CSSProperties}
        >
          <OrbitPlanet kind="saturn" size="11vmin" />
        </span>
        <span
          className="v2-geo-world-orbit v2-geo-world-orbit--d"
          style={{ "--geo-delay": "-70s" } as CSSProperties}
        >
          <OrbitPlanet kind="jupiter" size="8.5vmin" />
        </span>
        <span
          className="v2-geo-world-orbit v2-geo-world-orbit--e"
          style={{ "--geo-delay": "-10s" } as CSSProperties}
        >
          <OrbitPlanet kind="neptune" size="5.4vmin" />
        </span>
        <span
          className="v2-geo-world-orbit v2-geo-world-orbit--f"
          style={{ "--geo-delay": "-38s" } as CSSProperties}
        >
          <OrbitPlanet kind="venus" size="4.6vmin" />
        </span>
      </span>

      {/* A real 4D ring: tesseract, 16-cell and 24-cell turning in four
          dimensions while they orbit — the geometry doing orbit work. */}
      <span className="v2-geo-ring4d" aria-hidden="true">
        <SacredRing />
      </span>

      <span className="v2-geo-orbit v2-geo-orbit--a">
        <span className="v2-geo-plane">
          <SacredSigil variant="iris" />
        </span>
      </span>
      <span className="v2-geo-orbit v2-geo-orbit--b">
        <span className="v2-geo-plane">
          <SacredSigil variant="curtain" />
        </span>
      </span>
      <span className="v2-geo-orbit v2-geo-orbit--c">
        <span className="v2-geo-plane">
          <SacredSigil variant="iris" />
        </span>
      </span>

      <span className="v2-geo-cube v2-geo-cube--a">
        {Array.from({ length: 6 }, (_, index) => (
          <i key={index} />
        ))}
      </span>
      <span className="v2-geo-cube v2-geo-cube--b">
        {Array.from({ length: 6 }, (_, index) => (
          <i key={index} />
        ))}
      </span>
      <span className="v2-geo-cube v2-geo-cube--c">
        {Array.from({ length: 6 }, (_, index) => (
          <i key={index} />
        ))}
      </span>
    </div>
  );
}
