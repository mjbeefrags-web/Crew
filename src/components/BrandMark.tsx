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
const PLANETS = [
  { color: "#b69cff", radius: 96, size: 9 },
  { color: "#f2a0c4", radius: 134, size: 11 },
  { color: "#ff9d5c", radius: 178, size: 8 },
  { color: "#c9ef68", radius: 226, size: 12 },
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
            key={planet.color}
            className={`brand-planet brand-planet--${index + 1}`}
            style={
              {
                "--orbit-radius": `${planet.radius}px`,
                "--orbit-duration": `${orbitalPeriod(planet.radius)}s`,
                "--planet-color": planet.color,
                "--planet-size": `${planet.size}px`,
              } as CSSProperties
            }
          />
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
