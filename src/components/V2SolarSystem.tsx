import type { CSSProperties } from "react";
import { SacredSigil } from "./SacredSigil";

/**
 * Full solar system for v2.
 *
 * The sacred ring used to live on the logo; here it sits *behind* the product
 * and is synchronized: every orbit shares the same `--sys-period` base, planets
 * use integer-ratio periods, and the sacred core rotates once per full system
 * year. CSS-only, `aria-hidden`, reduced-motion safe. No GPU-heavy WebGL.
 *
 * "Move it from the logo to here behind it and synchronize it."
 */
const SYSTEM = [
  { name: "mercury", color: "#a89c8e", size: 6, orbit: 14, period: "6s" },
  { name: "venus", color: "#e2c294", size: 10, orbit: 22, period: "9s" },
  { name: "earth", color: "#72cfdf", size: 12, orbit: 32, period: "12s" },
  { name: "mars", color: "#cc7057", size: 9, orbit: 44, period: "16s" },
  { name: "jupiter", color: "#ded0ae", size: 20, orbit: 62, period: "24s" },
  { name: "saturn", color: "#d9c79a", size: 17, orbit: 78, period: "30s" },
  { name: "uranus", color: "#9fd8e0", size: 13, orbit: 94, period: "38s" },
  { name: "neptune", color: "#6f8fe0", size: 13, orbit: 110, period: "46s" },
] as const;

export function V2SolarSystem() {
  return (
    <div
      className="v2-solar"
      aria-hidden="true"
      style={{ "--sys-period": "24s" } as CSSProperties}
    >
      <span className="v2-solar-sun" />
      {SYSTEM.map((planet, index) => (
        <span
          key={planet.name}
          className={`v2-solar-orbit v2-solar-orbit--${index + 1}`}
          style={
            {
              "--period": planet.period,
              "--orbit": `${planet.orbit}%`,
              "--planet-size": `${planet.size}px`,
              "--planet-color": planet.color,
            } as CSSProperties
          }
        >
          <i className="v2-solar-planet" />
        </span>
      ))}
      <span className="v2-solar-core">
        <SacredSigil variant="iris" />
      </span>
    </div>
  );
}
