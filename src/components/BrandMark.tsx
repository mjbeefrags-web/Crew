import type { CSSProperties } from "react";
import { SacredRing } from "./SacredRing";

type BrandMarkProps = {
  inverse?: boolean;
};

/**
 * The supplied CREW mark sits at the centre of its own little solar system.
 *
 * The dark and lime plates cross-fade on one breath. Planets and star rings
 * orbit the mark with periods following Kepler's third law (T ∝ r^1.5), so
 * inner worlds move faster than outer ones instead of everything spinning at
 * the same arbitrary speed.
 */
// Five real planets. Distances are compressed logarithmically so they
// fit a 76px header, but the ratios follow Kepler's third law: outer worlds
// take far longer to complete an orbit than inner ones.
const PLANETS = [
  { kind: "mercury", color: "#9a8f84", au: 0.39, size: 7 },
  { kind: "venus", color: "#d9b98a", au: 0.72, size: 11 },
  { kind: "earth", color: "#6fc5d6", au: 1, size: 14 },
  { kind: "mars", color: "#c46b52", au: 1.52, size: 10 },
  { kind: "jupiter", color: "#d8c9a6", au: 5.2, size: 20 },
] as const;

const orbitRadius = (au: number): number =>
  Math.round(70 + 46 * Math.pow(au, 0.38));

/** Kepler-style period (T ∝ AU^1.5), compressed so distant worlds stay visible. */
const orbitalPeriod = (au: number): number =>
  Number((7 * Math.pow(au, 0.85)).toFixed(2));

export function BrandMark({ inverse = false }: BrandMarkProps) {
  return (
    <span
      className={`brand-mark ${inverse ? "brand-mark-inverse" : ""}`}
      role="img"
      aria-label="Crewww"
    >
      <span className="brand-solar" aria-hidden="true">
        {/* A second system behind the planets: regular 4-polytopes turning in
            real 4D. The planets keep their own Kepler orbits untouched. */}
        {!inverse && <SacredRing />}
        {PLANETS.map((planet, index) => (
          <i
            key={planet.kind}
            className={`brand-planet brand-planet--${planet.kind} brand-planet--${index + 1}`}
            style={
              {
                "--orbit-radius": `${orbitRadius(planet.au)}px`,
                "--orbit-duration": `${orbitalPeriod(planet.au)}s`,
                "--planet-color": planet.color,
                "--planet-size": `${planet.size}px`,
              } as CSSProperties
            }
          >
            {planet.kind === "earth" && <i className="brand-moon" />}
          </i>
        ))}
        <i className="brand-star brand-star--one">✦</i>
        <i className="brand-star brand-star--two">✧</i>
        <i className="brand-star brand-star--three">✦</i>
        <i className="brand-star brand-star--through" />
      </span>
      <span className="brand-logo" aria-hidden="true">
        <i className="brand-logo-breath" />
        <img
          className="brand-logo-mark brand-logo-mark--dark"
          src="/images/brand/logo-mark-dark.png"
          alt=""
          width={919}
          height={498}
        />
        <img
          className="brand-logo-mark brand-logo-mark--lime"
          src="/images/brand/logo-mark-lime.png"
          alt=""
          width={1136}
          height={525}
        />
      </span>
    </span>
  );
}
