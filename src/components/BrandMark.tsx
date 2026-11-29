import type { CSSProperties } from "react";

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
// Real solar-system worlds, painted with the CREWWW concept palette.
// T ∝ r^1.5 still governs their orbital speed.
const PLANETS = [
  { kind: "earth", color: "#6fc5d6", radius: 96, size: 14 },
  { kind: "mars", color: "#e0705a", radius: 134, size: 13 },
  { kind: "saturn", color: "#e8c98a", radius: 178, size: 19 },
  { kind: "jupiter", color: "#c9ef68", radius: 226, size: 16 },
] as const;

/** Orbital period in seconds, normalised so the inner planet takes 5s. */
const orbitalPeriod = (radius: number): number =>
  Number((5 * (radius / PLANETS[0].radius) ** 1.5).toFixed(2));

export function BrandMark({ inverse = false }: BrandMarkProps) {
  return (
    <span
      className={`brand-mark ${inverse ? "brand-mark-inverse" : ""}`}
      role="img"
      aria-label="Crewww"
    >
      <span className="brand-solar" aria-hidden="true">
        {PLANETS.map((planet, index) => (
          <i
            key={planet.kind}
            className={`brand-planet brand-planet--${planet.kind} brand-planet--${index + 1}`}
            style={
              {
                "--orbit-radius": `${planet.radius}px`,
                "--orbit-duration": `${orbitalPeriod(planet.radius)}s`,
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
