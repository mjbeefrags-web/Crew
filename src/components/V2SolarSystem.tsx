import type { CSSProperties } from "react";
import { SacredSigil } from "./SacredSigil";

/**
 * The living systems.
 *
 * Every v2 page gets its own solar system. They are built from the same parts
 * as v1 (the old mercury-to-jupiter palette, the eight-planet home system, the
 * five Psychedelic Minds worlds) but each variant has its own orbits, colours,
 * moons, rings and base period. Periods are integers, so the orbits stay in
 * sync instead of drifting into noise, and the core sigil turns once per
 * system year.
 *
 * CSS only: one transform per orbit, one per moon. No WebGL, no layout reads.
 */

export type SystemVariant =
  | "home"
  | "shop"
  | "arrivals"
  | "drops"
  | "drop"
  | "room"
  | "studio"
  | "commerce";

type Moon = {
  name: string;
  size: number;
  orbit: number;
  period: number;
  color?: string;
};

type PlanetKind =
  | "mercury"
  | "venus"
  | "earth"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune";

type Planet = {
  name: string;
  color: string;
  size: number;
  /** Orbit radius, as a percentage of the system box. */
  orbit: number;
  /** Seconds per revolution. Integer ratios keep the system in sync. */
  period: number;
  /** Optional real planet surface, drawn from the old CREWWW cosmos. */
  kind?: PlanetKind;
  moons?: readonly Moon[];
  ring?: boolean;
  reverse?: boolean;
};

type System = {
  /** Seconds for the whole system year / core rotation. */
  period: number;
  core: string;
  planets: readonly Planet[];
};

const SYSTEMS: Record<SystemVariant, System> = {
  // The original home system: all eight planets, the old palette, moons now.
  home: {
    period: 24,
    core: "#f3c969",
    planets: [
      {
        name: "mercury",
        kind: "mercury",
        color: "#a89c8e",
        size: 6,
        orbit: 14,
        period: 6,
      },
      {
        name: "venus",
        kind: "venus",
        color: "#e2c294",
        size: 10,
        orbit: 22,
        period: 9,
      },
      {
        name: "earth",
        kind: "earth",
        color: "#72cfdf",
        size: 12,
        orbit: 32,
        period: 12,
        moons: [
          { name: "luna", size: 3, orbit: 11, period: 3, color: "#f4f1e9" },
        ],
      },
      {
        name: "mars",
        kind: "mars",
        color: "#cc7057",
        size: 9,
        orbit: 44,
        period: 16,
      },
      {
        name: "jupiter",
        kind: "jupiter",
        color: "#ded0ae",
        size: 20,
        orbit: 62,
        period: 24,
        moons: [
          { name: "io", size: 4, orbit: 17, period: 4, color: "#f3c969" },
          { name: "europa", size: 3, orbit: 24, period: 7, color: "#e7f1ff" },
        ],
      },
      {
        name: "saturn",
        kind: "saturn",
        color: "#d9c79a",
        size: 17,
        orbit: 78,
        period: 30,
        ring: true,
        moons: [
          { name: "titan", size: 4, orbit: 21, period: 9, color: "#e2c294" },
        ],
      },
      {
        name: "uranus",
        kind: "uranus",
        color: "#9fd8e0",
        size: 13,
        orbit: 94,
        period: 38,
      },
      {
        name: "neptune",
        kind: "neptune",
        color: "#6f8fe0",
        size: 13,
        orbit: 110,
        period: 46,
        moons: [
          { name: "triton", size: 3, orbit: 14, period: 5, color: "#c9ef68" },
        ],
      },
    ],
  },

  // Shop: a hot pink system, fewer planets, wider breathing room.
  shop: {
    period: 30,
    core: "#ff4fa3",
    planets: [
      {
        name: "ruin",
        kind: "mercury",
        color: "#ff8fc4",
        size: 8,
        orbit: 17,
        period: 8,
      },
      {
        name: "spark",
        kind: "mars",
        color: "#ff4fa3",
        size: 13,
        orbit: 28,
        period: 13,
      },
      {
        name: "muse",
        kind: "jupiter",
        color: "#d7ff3f",
        size: 10,
        orbit: 40,
        period: 18,
      },
      {
        name: "echo",
        kind: "earth",
        color: "#72cfdf",
        size: 16,
        orbit: 55,
        period: 24,
        ring: true,
        moons: [
          { name: "luna", size: 4, orbit: 15, period: 5, color: "#f4f1e9" },
        ],
      },
      {
        name: "dream",
        kind: "saturn",
        color: "#b07cff",
        size: 22,
        orbit: 74,
        period: 32,
        moons: [
          { name: "hush", size: 4, orbit: 20, period: 6, color: "#ff8fc4" },
        ],
      },
      {
        name: "haze",
        kind: "uranus",
        color: "#f4f1e9",
        size: 12,
        orbit: 96,
        period: 40,
      },
      {
        name: "venom",
        kind: "neptune",
        color: "#c9ef68",
        size: 9,
        orbit: 116,
        period: 48,
      },
    ],
  },

  // New arrivals: a fast, tight, cyan system with a comet-like outer ring.
  arrivals: {
    period: 18,
    core: "#49e6ff",
    planets: [
      { name: "flash", color: "#bff6ff", size: 7, orbit: 12, period: 4 },
      { name: "wire", color: "#49e6ff", size: 9, orbit: 20, period: 6 },
      { name: "tape", color: "#f4f1e9", size: 11, orbit: 30, period: 9 },
      {
        name: "signal",
        kind: "saturn",
        color: "#d7ff3f",
        size: 14,
        orbit: 43,
        period: 12,
        ring: true,
      },
      {
        name: "static",
        kind: "earth",
        color: "#ff4fa3",
        size: 18,
        orbit: 61,
        period: 18,
        moons: [
          { name: "grain", size: 3, orbit: 15, period: 3, color: "#f4f1e9" },
          { name: "hiss", size: 3, orbit: 23, period: 5, color: "#49e6ff" },
        ],
      },
      { name: "new", color: "#b07cff", size: 10, orbit: 86, period: 26 },
    ],
  },

  // Drops: the five worlds, one planet each, held in a slow procession.
  drops: {
    period: 36,
    core: "#d7ff3f",
    planets: [
      { name: "loop", color: "#d7ff3f", size: 14, orbit: 18, period: 9 },
      { name: "scroll", color: "#49e6ff", size: 17, orbit: 32, period: 14 },
      {
        name: "becoming",
        kind: "earth",
        color: "#ff4fa3",
        size: 20,
        orbit: 48,
        period: 20,
        moons: [
          { name: "snow", size: 4, orbit: 18, period: 5, color: "#f4f1e9" },
        ],
      },
      { name: "frequency", color: "#b07cff", size: 18, orbit: 68, period: 27 },
      {
        name: "tabs",
        kind: "saturn",
        color: "#f4f1e9",
        size: 22,
        orbit: 92,
        period: 36,
        ring: true,
        moons: [
          { name: "tab", size: 3, orbit: 22, period: 6, color: "#d7ff3f" },
          { name: "scroll", size: 3, orbit: 30, period: 9, color: "#49e6ff" },
        ],
      },
    ],
  },

  // The drop page: a deeper violet system, quick inner orbits, slow giants.
  drop: {
    period: 42,
    core: "#b07cff",
    planets: [
      { name: "seed", color: "#f4f1e9", size: 6, orbit: 13, period: 5 },
      { name: "iris", color: "#b07cff", size: 11, orbit: 22, period: 8 },
      {
        name: "mind",
        color: "#ff4fa3",
        size: 15,
        orbit: 34,
        period: 12,
        moons: [
          { name: "pupil", size: 4, orbit: 14, period: 4, color: "#f4f1e9" },
        ],
      },
      { name: "wave", color: "#49e6ff", size: 12, orbit: 48, period: 17 },
      {
        name: "bloom",
        kind: "saturn",
        color: "#d7ff3f",
        size: 19,
        orbit: 65,
        period: 24,
        ring: true,
      },
      {
        name: "deep",
        kind: "earth",
        color: "#6f8fe0",
        size: 16,
        orbit: 84,
        period: 33,
        reverse: true,
        moons: [
          { name: "drift", size: 3, orbit: 18, period: 6, color: "#9fd8e0" },
        ],
      },
      { name: "return", color: "#e2c294", size: 11, orbit: 108, period: 42 },
    ],
  },

  // The room: the widest system, nine bodies, the most moons, slowest year.
  room: {
    period: 48,
    core: "#49e6ff",
    planets: [
      { name: "door", color: "#f4f1e9", size: 6, orbit: 11, period: 6 },
      { name: "room", color: "#49e6ff", size: 10, orbit: 18, period: 9 },
      { name: "eye", color: "#d7ff3f", size: 13, orbit: 27, period: 12 },
      {
        name: "chair",
        color: "#ff4fa3",
        size: 9,
        orbit: 36,
        period: 16,
        moons: [
          { name: "dust", size: 3, orbit: 12, period: 4, color: "#f4f1e9" },
        ],
      },
      {
        name: "lamp",
        kind: "saturn",
        color: "#e2c294",
        size: 16,
        orbit: 47,
        period: 21,
        ring: true,
      },
      {
        name: "mirror",
        color: "#9fd8e0",
        size: 12,
        orbit: 59,
        period: 27,
        reverse: true,
        moons: [
          { name: "self", size: 3, orbit: 16, period: 5, color: "#49e6ff" },
          { name: "other", size: 3, orbit: 24, period: 8, color: "#ff4fa3" },
        ],
      },
      {
        name: "floor",
        kind: "earth",
        color: "#b07cff",
        size: 20,
        orbit: 74,
        period: 34,
        moons: [
          { name: "luna", size: 4, orbit: 18, period: 7, color: "#f4f1e9" },
        ],
      },
      {
        name: "ceiling",
        color: "#ded0ae",
        size: 15,
        orbit: 91,
        period: 40,
        moons: [
          { name: "wire", size: 4, orbit: 20, period: 7, color: "#c9ef68" },
        ],
      },
      { name: "exit", color: "#f4f1e9", size: 8, orbit: 112, period: 48 },
    ],
  },

  // About / contact: a quiet bone-and-ink system, still turning.
  studio: {
    period: 27,
    core: "#f4f1e9",
    planets: [
      { name: "pencil", color: "#e2c294", size: 7, orbit: 16, period: 6 },
      { name: "paper", color: "#f4f1e9", size: 12, orbit: 28, period: 10 },
      {
        name: "ink",
        color: "#a89c8e",
        size: 9,
        orbit: 42,
        period: 15,
        ring: true,
      },
      {
        name: "press",
        kind: "saturn",
        color: "#d9c79a",
        size: 17,
        orbit: 60,
        period: 21,
        moons: [
          { name: "proof", size: 3, orbit: 17, period: 5, color: "#f4f1e9" },
        ],
      },
      {
        name: "studio",
        kind: "earth",
        color: "#72cfdf",
        size: 13,
        orbit: 82,
        period: 27,
        moons: [
          { name: "luna", size: 3, orbit: 13, period: 6, color: "#f4f1e9" },
        ],
      },
    ],
  },

  // Cart / checkout / account: a restrained acid system, no ring noise.
  commerce: {
    period: 33,
    core: "#c9ef68",
    planets: [
      { name: "bag", color: "#c9ef68", size: 8, orbit: 18, period: 7 },
      { name: "size", color: "#f4f1e9", size: 11, orbit: 32, period: 11 },
      {
        name: "parcel",
        kind: "earth",
        color: "#e2c294",
        size: 15,
        orbit: 50,
        period: 17,
        moons: [
          { name: "luna", size: 4, orbit: 14, period: 5, color: "#f4f1e9" },
        ],
      },
      {
        name: "courier",
        color: "#49e6ff",
        size: 12,
        orbit: 71,
        period: 24,
        moons: [
          { name: "route", size: 3, orbit: 15, period: 5, color: "#f4f1e9" },
        ],
      },
      {
        name: "home",
        kind: "saturn",
        color: "#ff4fa3",
        size: 18,
        orbit: 96,
        period: 33,
      },
    ],
  },
};

export function V2SolarSystem({
  variant = "home",
  className = "",
}: {
  variant?: SystemVariant;
  className?: string;
}) {
  const system = SYSTEMS[variant];

  return (
    <div
      className={`v2-solar v2-solar--${variant} ${className}`.trim()}
      aria-hidden="true"
      style={
        {
          "--sys-period": `${system.period}s`,
          "--sys-core": system.core,
        } as CSSProperties
      }
    >
      <span className="v2-solar-sun" />
      {system.planets.map((planet, index) => (
        <span
          key={`${variant}-${planet.name}`}
          className="v2-solar-orbit"
          style={
            {
              "--period": `${planet.period}s`,
              "--orbit": `${planet.orbit}%`,
              "--planet-size": `${planet.size}px`,
              "--planet-color": planet.color,
              "--orbit-index": index,
              animationDirection: planet.reverse ? "reverse" : undefined,
            } as CSSProperties
          }
        >
          <span className="v2-solar-body">
            <i
              className={`v2-solar-planet v2-solar-planet--${planet.kind ?? planet.name}`}
            />
            {planet.ring && (
              <i
                className={`v2-solar-ring v2-solar-ring--${planet.kind ?? planet.name}`}
              />
            )}
            {planet.moons?.map((moon) => (
              <span
                key={`${planet.name}-${moon.name}`}
                className="v2-solar-moon-orbit"
                style={
                  {
                    "--moon-orbit": `${moon.orbit}px`,
                    "--moon-period": `${moon.period}s`,
                    "--moon-size": `${moon.size}px`,
                    "--moon-color": moon.color ?? "#f4f1e9",
                  } as CSSProperties
                }
              >
                <i className="v2-solar-moon" />
              </span>
            ))}
          </span>
        </span>
      ))}
      <span className="v2-solar-core">
        <SacredSigil variant="iris" />
      </span>
    </div>
  );
}
