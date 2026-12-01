/**
 * The numbers this site is built on.
 *
 * Nothing in here is invented: every constant is either a mathematical
 * constant, a ratio between two of them, a Fibonacci term, an angle of a
 * regular polygon, or a count from the Platonic / regular 4-polytope tables.
 * The stylesheet mirrors these in `src/styles/sacred-metrics.css`; the test
 * file pins them, so a "sacred" number that stops being real fails CI.
 */

/** (1 + √5) / 2 — the golden ratio. */
export const PHI = (1 + Math.sqrt(5)) / 2;
/** 1/φ = φ − 1. The inverse used for nested scales. */
export const PHI_INVERSE = PHI - 1;
/** φ² = φ + 1. */
export const PHI_SQUARED = PHI * PHI;

export const SQRT2 = Math.SQRT2;
export const SQRT3 = Math.sqrt(3);
export const SQRT5 = Math.sqrt(5);

/** Fibonacci terms used as the spacing scale, in CSS pixels. */
export const FIBONACCI = [3, 5, 8, 13, 21, 34, 55, 89] as const;

/**
 * Durations in milliseconds, taken from the Fibonacci sequence so the timing
 * scale and the spacing scale are the same series.
 */
export const DURATIONS = {
  instant: 144,
  fast: 233,
  base: 377,
  slow: 610,
  deliberate: 987,
  breath: 1597,
  orbit: 2584,
} as const;

/**
 * Easing curves built from 1/φ (0.618) and 1/φ² (0.382): the classic
 * "ease-in-out with an organic imbalance" rather than the symmetric 0.5/0.5.
 */
export const EASINGS = {
  golden: "cubic-bezier(0.236, 0.618, 0.382, 1)",
  flare: "cubic-bezier(0.382, 0, 0.618, 1)",
  settle: "cubic-bezier(0.618, 0, 0.382, 1)",
} as const;

/** Interior/exterior angles of the regular polygons the sigils use. */
export const ANGLES = {
  triangle: 60,
  pentagon: 72,
  pentagram: 36,
  hexagon: 60,
  golden: 137.507764, // the golden angle, 360/φ²
  circle: 360,
} as const;

/** Vertices (V), edges (E) and faces (F) of the five Platonic solids. */
export const PLATONIC = {
  tetrahedron: { V: 4, E: 6, F: 4 },
  cube: { V: 8, E: 12, F: 6 },
  octahedron: { V: 6, E: 12, F: 8 },
  dodecahedron: { V: 20, E: 30, F: 12 },
  icosahedron: { V: 12, E: 30, F: 20 },
} as const;

/** The six convex regular 4-polytopes, with their cell/edge/vertex counts. */
export const POLYCHORA_COUNTS = {
  "5-cell": { V: 5, E: 10, F: 10, C: 5 },
  "8-cell": { V: 16, E: 32, F: 24, C: 8 },
  "16-cell": { V: 8, E: 24, F: 32, C: 16 },
  "24-cell": { V: 24, E: 96, F: 96, C: 24 },
  "120-cell": { V: 600, E: 1200, F: 720, C: 120 },
  "600-cell": { V: 120, E: 720, F: 1200, C: 600 },
} as const;

/**
 * A φ-nested length scale: every step is the previous one divided by φ.
 * Used for the ring, the halo and the sigil radii so concentric layers share
 * one ratio instead of arbitrary pixel values.
 */
export function goldenScale(base: number, steps: number): number[] {
  return Array.from(
    { length: steps },
    (_, index) => base / Math.pow(PHI, index),
  );
}
