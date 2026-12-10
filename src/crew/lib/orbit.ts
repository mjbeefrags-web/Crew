/**
 * The flight round the hole, as keyframes for the page change.
 *
 * The page is carried corner to corner round the hole: out to the right,
 * across to the top left, down to the bottom right, over to the left; it
 * dives through the horizon in the middle and is spat out to the top; one
 * last tight swing, and it falls in for good. Arriving runs a short flight
 * out of the hole: spat out to the top left, swung across, settling to rest.
 *
 * - Kepler sets the pace: each leg takes time in proportion to (distance
 *   from the hole)^(3/2), as an orbit's period does. Wide swings are
 *   unhurried; close to the hole everything whips.
 * - The path is a cubic curve through the corners, knotted in time, so
 *   position and speed both change smoothly (no corners, no jerks), and it
 *   is sampled finely enough that each keyframe step is shorter than a
 *   screen frame.
 * - Depth is real 3D (perspective from the hole, which is the transform
 *   origin), so the page passes in front of and behind the hole, and the
 *   eye stays on the hole while the page is carried round it.
 * - The page banks into its turns by how fast it is moving and which way.
 */

/** A point the flight passes through: x and y as fractions of half the
 *  screen (right and down positive), z in px (toward you positive). */
export type Waypoint = { x: number; y: number; z: number; opacity?: number };

export type FlightFrame = {
  offset: number;
  x: number;
  y: number;
  z: number;
  /** Bank, degrees: about the vertical and the horizontal. */
  ry: number;
  rx: number;
  opacity: number;
};

/** Falling in, from the page at rest (relative to the hole). */
export const FALL: readonly Waypoint[] = [
  { x: 0, y: 0, z: 0 },
  { x: 0.55, y: 0.08, z: 90 }, // out to the right
  { x: -0.5, y: -0.42, z: -40 }, // across to the top left
  { x: 0.42, y: 0.4, z: 60 }, // down to the bottom right
  { x: -0.55, y: 0.02, z: 0 }, // over to the left
  { x: 0, y: 0, z: -1500, opacity: 0.12 }, // through the horizon
  { x: 0.08, y: -0.5, z: 70, opacity: 1 }, // spat out to the top
  { x: 0.26, y: 0.12, z: -300 }, // one last tight swing
  { x: 0, y: 0, z: -2400, opacity: 0 }, // in for good
];

/** Arriving, from the hole to the page at rest (relative to the centre). */
export const RISE: readonly Waypoint[] = [
  { x: 0, y: 0, z: -1800, opacity: 0 },
  { x: -0.4, y: -0.36, z: 60, opacity: 1 }, // spat out to the top left
  { x: 0.3, y: 0.26, z: -30 }, // swung across
  { x: 0, y: 0, z: 0 }, // at rest
];

/** Below this distance a leg stops getting quicker (it would vanish at 0). */
const INNERMOST = 0.2;

/** When the flight reaches each waypoint (0..1): Kepler, T ∝ r^(3/2). */
export function knots(points: readonly Waypoint[]): number[] {
  const r = points.map((point) => Math.hypot(point.x, point.y));
  // The page at rest is not at the hole (it only starts there on screen):
  // the first leg is timed by the swing it opens with.
  r[0] = r[0]! || r[1]!;
  const legs = points
    .slice(1)
    .map((_, i) => Math.max((r[i]! + r[i + 1]!) / 2, INNERMOST) ** 1.5);
  const total = legs.reduce((sum, leg) => sum + leg, 0);
  let t = 0;
  return [0, ...legs.map((leg) => (t += leg / total))].map((value, i, all) =>
    i === all.length - 1 ? 1 : value,
  );
}

type Vec = [number, number, number, number];
const vec = (p: Waypoint, w: number, h: number, last: number): Vec => [
  p.x * w,
  p.y * h,
  p.z,
  p.opacity ?? last,
];

/**
 * Sample the flight. `atRest` says which ends start or stop still: the
 * fall starts still and keeps its speed into the hole; the rise leaves the
 * hole at speed and comes to rest.
 */
export function flight(
  points: readonly Waypoint[],
  size: { width: number; height: number },
  atRest: { start: boolean; end: boolean },
  steps = 128,
): FlightFrame[] {
  const w = size.width / 2;
  const h = size.height / 2;
  let carried = 1;
  const p = points.map((point) => {
    const v = vec(point, w, h, carried);
    carried = v[3];
    return v;
  });
  const t = knots(points);
  const n = p.length - 1;
  // Tangents (per unit time): neighbour differences over their time span.
  const m: Vec[] = p.map((_, i) => {
    if (i === 0) {
      if (atRest.start) return [0, 0, 0, 0];
      return p[0]!.map((_, k) => (p[1]![k]! - p[0]![k]!) / t[1]!) as Vec;
    }
    if (i === n) {
      if (atRest.end) return [0, 0, 0, 0];
      return p[n]!.map(
        (_, k) => (p[n]![k]! - p[n - 1]![k]!) / (t[n]! - t[n - 1]!),
      ) as Vec;
    }
    return p[i]!.map((_, k) => {
      const before = p[i - 1]![k]!;
      const here = p[i]![k]!;
      const after = p[i + 1]![k]!;
      // Depth and fade are monotone between points (Fritsch–Butland:
      // harmonic mean of the two slopes, level where they turn), so they
      // never overshoot: no surprise lurch toward you. Across and up keep
      // flowing through the corners.
      if (k >= 2) {
        const d0 = (here - before) / (t[i]! - t[i - 1]!);
        const d1 = (after - here) / (t[i + 1]! - t[i]!);
        return d0 * d1 <= 0 ? 0 : 2 / (1 / d0 + 1 / d1);
      }
      return (after - before) / (t[i + 1]! - t[i - 1]!);
    }) as Vec;
  });
  const at = (u: number): Vec => {
    let i = 0;
    while (i < n - 1 && u > t[i + 1]!) i += 1;
    const span = t[i + 1]! - t[i]!;
    const s = (u - t[i]!) / span;
    const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
    const h10 = s ** 3 - 2 * s ** 2 + s;
    const h01 = -2 * s ** 3 + 3 * s ** 2;
    const h11 = s ** 3 - s ** 2;
    return p[i]!.map(
      (_, k) =>
        h00 * p[i]![k]! +
        h10 * span * m[i]![k]! +
        h01 * p[i + 1]![k]! +
        h11 * span * m[i + 1]![k]!,
    ) as Vec;
  };
  const d = 1e-3;
  const velocity = (u: number) => {
    const a = at(Math.max(0, u - d));
    const b = at(Math.min(1, u + d));
    const span = Math.min(1, u + d) - Math.max(0, u - d);
    return [(b[0] - a[0]) / span, (b[1] - a[1]) / span] as const;
  };
  // Full bank at about the speed of the widest swings.
  const reference = Math.max(w, h) * 3;
  const bank = (v: number) => 22 * Math.tanh(v / reference);
  const raw = Array.from({ length: steps + 1 }, (_, index) => {
    const u = index / steps;
    const [x, y, z, opacity] = at(u);
    const [vx, vy] = velocity(u);
    const still =
      (index === 0 && atRest.start) || (index === steps && atRest.end);
    return {
      u,
      x,
      y,
      z,
      opacity,
      ry: still ? 0 : bank(vx),
      rx: still ? 0 : -bank(vy),
    };
  });
  // The lean follows the turns gradually: a binomial blur over nearby
  // frames, so the bank never snaps where the speed changes fast.
  const weights = [1, 6, 15, 20, 15, 6, 1];
  const soften = (key: "rx" | "ry", index: number) => {
    let sum = 0;
    let weight = 0;
    weights.forEach((w, j) => {
      const frame = raw[index + j - 3];
      if (!frame) return;
      sum += frame[key] * w;
      weight += w;
    });
    return sum / weight;
  };
  // Ends stay exact (at rest means level), the blur eases in from them.
  const blend = (key: "rx" | "ry", index: number) => {
    const f = Math.min(1, index / 4, (raw.length - 1 - index) / 4);
    return raw[index]![key] * (1 - f) + soften(key, index) * f;
  };
  return raw.map((frame, index) => ({
    offset: frame.u,
    x: frame.x,
    y: frame.y,
    z: frame.z,
    ry: blend("ry", index),
    rx: blend("rx", index),
    opacity: Math.min(1, Math.max(0, frame.opacity)),
  }));
}

/** The CSS transform for one frame; the vanishing point is the origin. */
export function flightTransform(frame: FlightFrame): string {
  const f = (n: number) => (Math.abs(n) < 5e-4 ? "0" : n.toFixed(2));
  return (
    `perspective(1000px) translate3d(${f(frame.x)}px, ${f(frame.y)}px, ${f(frame.z)}px) ` +
    `rotateY(${f(frame.ry)}deg) rotateX(${f(frame.rx)}deg)`
  );
}

/**
 * A CSS cubic-bezier easing as a function of time (0..1 -> 0..1), so eased
 * values can be baked into keyframes that run on linear time alongside the
 * swing (which keeps its own, physical, pace).
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (t: number) => number {
  const at = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  const slope = (a: number, b: number, s: number) =>
    3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s ** 2;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    // Newton's method for the curve parameter whose x is t, then bisection
    // if the slope is too flat to trust.
    let s = t;
    for (let i = 0; i < 8; i += 1) {
      const dx = at(x1, x2, s) - t;
      const d = slope(x1, x2, s);
      if (Math.abs(dx) < 1e-7) return at(y1, y2, s);
      if (Math.abs(d) < 1e-6) break;
      s -= dx / d;
    }
    let lo = 0;
    let hi = 1;
    s = t;
    for (let i = 0; i < 40; i += 1) {
      const x = at(x1, x2, s);
      if (Math.abs(x - t) < 1e-7) break;
      if (x < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return at(y1, y2, s);
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export type PullFrame = { offset: number; transform: string; opacity: number };

/**
 * One piece of the page pulled into the hole (or thrown back out of it),
 * as keyframes. `toHole` is the vector from the piece's centre to the hole,
 * px; `seed` makes each piece's tremor its own.
 *
 * Falling in: a tidal tremor builds (a few px, ~20 Hz) while the piece
 * creeps toward the hole; then it falls, as from rest (the distance gone
 * grows like t²), swirling a little round the hole, stretched along the
 * line to it and squeezed across (spaghettified), shrinking, and fading in
 * the last stretch. Coming out: the same, run softly backwards: the piece
 * starts a quarter of the way in, stretched and dim, and settles with a
 * tremor that dies away.
 */
export function pullFrames(
  toHole: { x: number; y: number },
  direction: "in" | "out",
  seed = 0,
  steps = 40,
): PullFrame[] {
  const d = Math.hypot(toHole.x, toHole.y) || 1;
  const ux = toHole.x / d;
  const uy = toHole.y / d;
  const theta = Math.atan2(uy, ux);
  const phase = [seed * 1.7, seed * 2.3 + 1, seed * 0.9 + 2, seed * 3.1 + 3];
  const f = (n: number) => (Math.abs(n) < 5e-4 ? "0" : n.toFixed(3));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    let g: number; // how far in, 0..1
    let tremor: number; // px
    let swirl: number; // radians round the hole
    let opacity: number;
    if (direction === "in") {
      const fall = Math.max(0, (t - 0.28) / 0.72);
      g = 0.06 * smooth(0, 0.3, t) + 0.94 * fall ** 2.2;
      tremor = 5 * smooth(0, 0.22, t) * (1 - smooth(0.45, 0.8, t));
      swirl = ((24 * Math.PI) / 180) * g ** 1.5;
      opacity = 1 - smooth(0.78, 1, t);
    } else {
      const left = (1 - t) ** 3;
      g = 0.25 * left;
      tremor = 4 * smooth(0, 0.12, t) * (1 - t) ** 2;
      swirl = ((-10 * Math.PI) / 180) * left;
      opacity = smooth(0, 0.35, t);
    }
    // Where the piece's centre is, relative to where it rests.
    const r = d * (1 - g);
    const c = Math.cos(swirl);
    const s = Math.sin(swirl);
    const fromHoleX = -ux * r;
    const fromHoleY = -uy * r;
    let x = toHole.x + fromHoleX * c - fromHoleY * s;
    let y = toHole.y + fromHoleX * s + fromHoleY * c;
    const w = 2 * Math.PI * t;
    x +=
      tremor *
      (0.6 * Math.sin(9 * w + phase[0]!) + 0.4 * Math.sin(14 * w + phase[1]!));
    y +=
      tremor *
      (0.6 * Math.sin(10 * w + phase[2]!) + 0.4 * Math.sin(13 * w + phase[3]!));
    const stretch = 0.55 * g * g;
    const size = 1 - 0.85 * g ** 1.6;
    const along = (1 + stretch) * size;
    const across = size / Math.sqrt(1 + stretch);
    const angle = (theta * 180) / Math.PI;
    const spin = (swirl * 0.5 * 180) / Math.PI;
    const last = direction === "out" && i === steps;
    return {
      offset: t,
      transform: last
        ? "none"
        : `translate(${f(x)}px, ${f(y)}px) rotate(${f(angle + spin)}deg) scale(${f(along)}, ${f(across)}) rotate(${f(-angle)}deg)`,
      opacity: Math.min(1, Math.max(0, opacity)),
    };
  });
}
