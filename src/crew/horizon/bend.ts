/**
 * How light bends round the hole, worked out once.
 *
 * A photon's path round a non-spinning hole lies in one plane and depends on
 * nothing but its impact parameter b (how wide of the hole it would pass if it
 * went straight). So instead of following every pixel's ray every frame, the
 * paths are followed once, here, and kept as a table: for each b, how far out
 * the ray is when it has gone a given angle round the hole. The shader
 * (webgl.ts) works out at which angles a ray meets the disk's plane, for any
 * tilt, and looks the distance up.
 *
 * Units, start and sky as in the shader: G = c = M = 1; rays start 40 M in
 * front of the hole, travelling straight at the sky behind it.
 *
 * Binet's equation, u'' + u = 3u² with u = 1/r, stepped with Runge–Kutta over
 * the angle χ, measured from straight in front of the hole: χ = π is straight
 * behind it, and each further π is another half turn.
 */

/** The shadow's edge, 3√3 M. */
export const B_CRIT = 5.196152;
/** Where rays begin, in front of the hole. */
export const START = 40;
/** The sky's plane behind it: the Einstein ring lands at about 2.6 shadows. */
export const SOURCE = 37.3;

/** Paths: b from 0 to B_WIDE across, packed closest round the shadow's edge,
 *  where they change fastest; the angle from 0 to 3π down. */
export const PATHS_W = 512;
export const PATHS_H = 256;
export const B_WIDE = 18;
export const CHI_MAX = Math.PI * 3;
/** The sky: b from the shadow's edge to B_FAR. */
export const SKY_W = 2048;
export const B_FAR = 260;

const U_MAX = 0.5;

/** Which column of the paths a b is in, 0 to 1. */
export const columnOf = (b: number) =>
  b < B_CRIT
    ? 0.5 - 0.5 * Math.sqrt((B_CRIT - b) / B_CRIT)
    : 0.5 + 0.5 * Math.sqrt((b - B_CRIT) / (B_WIDE - B_CRIT));
const bOf = (column: number) => {
  const s = (column - 0.5) * 2;
  return s < 0 ? B_CRIT * (1 - s * s) : B_CRIT + s * s * (B_WIDE - B_CRIT);
};

/** 1/r along the ray with impact parameter `b`, at `count` even angles. */
function followRow(
  b: number,
  count: number,
  out: Float32Array,
  substeps: number,
) {
  const step = CHI_MAX / (count - 1);
  const h = step / substeps;
  const r0 = Math.hypot(b, START);
  const chi0 = Math.atan2(b, START);
  let u = 1 / r0;
  let v = START / (r0 * Math.max(b, 1e-4));
  // To the first even angle past the start, then on from there.
  let gone = 0;
  const advance = (d: number) => {
    const f = (x: number) => 3 * x * x - x;
    const k1 = v;
    const l1 = f(u);
    const k2 = v + 0.5 * d * l1;
    const l2 = f(u + 0.5 * d * k1);
    const k3 = v + 0.5 * d * l2;
    const l3 = f(u + 0.5 * d * k2);
    const k4 = v + d * l3;
    const l4 = f(u + d * k3);
    u += (d / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    v += (d / 6) * (l1 + 2 * l2 + 2 * l3 + l4);
  };
  for (let i = 0; i < count; i += 1) {
    const chi = i * step;
    if (chi <= chi0) {
      // Before the start the path is the straight line it came in on.
      out[i] = Math.min(Math.sin(chi) / Math.max(b, 1e-4), U_MAX);
      continue;
    }
    if (gone === 0) {
      const lead = chi - chi0;
      const n = Math.max(1, Math.ceil(lead / h));
      for (let k = 0; k < n && gone === 0; k += 1) {
        advance(lead / n);
        if (u >= U_MAX) gone = U_MAX;
      }
      if (gone === 0) gone = -1;
    } else if (gone === -1) {
      for (let k = 0; k < substeps && gone === -1; k += 1) {
        advance(h);
        if (u >= U_MAX) gone = U_MAX;
        else if (u <= 0) gone = -2;
      }
    }
    // Inside the hole, or away for good.
    out[i] = gone === U_MAX ? U_MAX : gone === -2 ? 0 : u;
  }
}

/** Where the ray with impact parameter `b` meets the sky's plane, on its own
 *  side of the hole (negative: it has crossed to the other), and how squarely. */
export function followToSky(
  b: number,
  fine = 1,
): { x: number; forward: number } {
  let x = b;
  let z = -START;
  let vx = 0;
  let vz = 1;
  const h2 = b * b;
  let r = Math.hypot(x, z);
  let k = (-3 * h2) / r ** 5;
  for (let i = 0; i < 4000; i += 1) {
    if (r < 2) return { x: 0, forward: -1 };
    if (z > SOURCE || r > 80) break;
    const dt = Math.min(2, Math.max(0.01, 0.025 * (r - 1.6))) * fine;
    const hx = vx + 0.5 * dt * k * x;
    const hz = vz + 0.5 * dt * k * z;
    x += dt * hx;
    z += dt * hz;
    r = Math.hypot(x, z);
    k = (-3 * h2) / r ** 5;
    vx = hx + 0.5 * dt * k * x;
    vz = hz + 0.5 * dt * k * z;
  }
  const speed = Math.hypot(vx, vz);
  const forward = vz / speed;
  if (forward <= 0.02) return { x: 0, forward };
  return { x: x + (vx / vz) * (SOURCE - z), forward };
}

const pack = (out: Uint8Array, at: number, value: number) => {
  const n = Math.round(Math.min(1, Math.max(0, value)) * 65535);
  out[at] = n >> 8;
  out[at + 1] = n & 255;
};
const unpack = (from: Uint8Array, at: number) =>
  (from[at]! * 256 + from[at + 1]!) / 65535;

export type Bend = {
  /** RGBA, two bytes each: 1/r over its largest, here and at the next angle. */
  paths: Uint8Array;
  /** RGBA, two bytes each: how far the sky has moved, d/(4 + d), and how
   *  squarely it is met. */
  sky: Uint8Array;
};

let built: Bend | null = null;

export function buildBend(): Bend {
  if (built) return built;
  const paths = new Uint8Array(PATHS_W * PATHS_H * 4);
  const row = new Float32Array(PATHS_H);
  for (let i = 0; i < PATHS_W; i += 1) {
    followRow(bOf(i / (PATHS_W - 1)), PATHS_H, row, 3);
    for (let j = 0; j < PATHS_H; j += 1) {
      const at = (j * PATHS_W + i) * 4;
      pack(paths, at, row[j]! / U_MAX);
      pack(paths, at + 2, row[Math.min(j + 1, PATHS_H - 1)]! / U_MAX);
    }
  }
  const sky = new Uint8Array(SKY_W * 4);
  for (let i = 0; i < SKY_W; i += 1) {
    const s = i / (SKY_W - 1);
    const b = B_CRIT + s * s * (B_FAR - B_CRIT);
    const { x, forward } = followToSky(b);
    const moved = forward > 0.02 ? Math.max(b - x, 0) : 1e6;
    pack(sky, i * 4, moved / (4 + moved));
    pack(sky, i * 4 + 2, Math.max(forward, 0));
  }
  built = { paths, sky };
  return built;
}

/** The tables read the way the shader reads them. */
export function radiusAt(b: number, chi: number): number {
  const { paths } = buildBend();
  const x = Math.min(1, columnOf(b)) * (PATHS_W - 1);
  const y = Math.min(1, chi / CHI_MAX) * (PATHS_H - 1);
  const i = Math.min(Math.floor(x), PATHS_W - 2);
  const j = Math.floor(y);
  const at = (c: number) => {
    const p = (j * PATHS_W + c) * 4;
    return (
      unpack(paths, p) + (unpack(paths, p + 2) - unpack(paths, p)) * (y - j)
    );
  };
  const u = (at(i) + (at(i + 1) - at(i)) * (x - i)) * U_MAX;
  return 1 / Math.max(u, 1e-4);
}

export function skyAt(b: number): { x: number; forward: number } {
  const { sky } = buildBend();
  const s =
    Math.sqrt(Math.min(1, (b - B_CRIT) / (B_FAR - B_CRIT))) * (SKY_W - 1);
  const i = Math.min(Math.floor(s), SKY_W - 2);
  const mix = (o: number) =>
    unpack(sky, i * 4 + o) +
    (unpack(sky, i * 4 + 4 + o) - unpack(sky, i * 4 + o)) * (s - i);
  const m = Math.min(mix(0), 0.9999);
  return { x: b - (4 * m) / (1 - m), forward: mix(2) };
}
