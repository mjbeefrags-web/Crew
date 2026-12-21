/**
 * The voyage renderer's physics, in TypeScript, line for line with the
 * shader in voyageGl.ts, so it can be tested against theory
 * (geodesic.test.ts). Change one, change the other.
 *
 * Schwarzschild, geometric units (G = c = M = 1): horizon r = 2, photon
 * sphere r = 3, innermost stable circular orbit r = 6.
 *
 * Light: a null geodesic's orbit obeys Binet's equation u'' + u = 3u²
 * (u = 1/r). The same orbit is traced in flat Cartesian space by a particle
 * under a = −3h²x/r⁵ (h = |x × v|), stepped with velocity Verlet.
 *
 * The camera hovers (a static observer). A ray it sees at angle ψ from the
 * outward radial has impact parameter b = r·sinψ/√(1 − 2/r), and Binet's
 * first integral (du/dφ)² = 1/b² − u²(1 − 2u) fixes the radial rate. Both
 * hold if the starting velocity keeps the radial part cos ψ and divides the
 * sideways part by √(1 − 2/r).
 */
export type V3 = readonly [number, number, number];

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: V3) => Math.sqrt(dot(a, a));
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const HORIZON = 2;
export const ISCO = 6;

/** The ray's starting velocity for a hovering camera at `pos` looking along
 *  the unit vector `dir` (both in the hole's frame). */
export function launch(pos: V3, dir: V3): V3 {
  const r = length(pos);
  const n: V3 = [pos[0] / r, pos[1] / r, pos[2] / r];
  const cosPsi = dot(dir, n);
  const lapse = Math.sqrt(Math.max(1 - 2 / r, 0.02));
  return [
    cosPsi * n[0] + (dir[0] - cosPsi * n[0]) / lapse,
    cosPsi * n[1] + (dir[1] - cosPsi * n[1]) / lapse,
    cosPsi * n[2] + (dir[2] - cosPsi * n[2]) / lapse,
  ];
}

/** The ray's starting velocity for a camera moving at `velocity` (fraction
 *  of c, measured by a hovering observer where it is) looking along `dir`:
 *  aberration first (it sees each direction where a hovering camera would
 *  see it nearer the way it moves), then the hovering launch. Also returns
 *  the Doppler factor 1/(γ(1 − v·cos θ')). Line for line with the shader. */
export function launchMoving(
  pos: V3,
  dir: V3,
  velocity: V3,
): { vel: V3; doppler: number } {
  const speed = length(velocity);
  if (speed < 1e-4) return { vel: launch(pos, dir), doppler: 1 };
  const n: V3 = [velocity[0] / speed, velocity[1] / speed, velocity[2] / speed];
  const c1 = dot(dir, n);
  const c0 = (c1 - speed) / (1 - speed * c1);
  const perp: V3 = [dir[0] - c1 * n[0], dir[1] - c1 * n[1], dir[2] - c1 * n[2]];
  const pl = length(perp);
  const s = Math.sqrt(Math.max(1 - c0 * c0, 0)) / (pl > 1e-6 ? pl : 1);
  const look: V3 = [
    c0 * n[0] + perp[0] * s,
    c0 * n[1] + perp[1] * s,
    c0 * n[2] + perp[2] * s,
  ];
  return {
    vel: launch(pos, look),
    doppler: Math.sqrt(1 - speed * speed) / (1 - speed * c1),
  };
}

/**
 * The ray's starting velocity for a camera falling freely from rest far
 * away (speed β = √(2/r) inward; Painlevé–Gullstrand's "rain" frame), which
 * works on both sides of the horizon. Seen at cosine μ from the outward
 * radial, the photon's energy at infinity is ε(1 + βμ), so its impact
 * parameter is b = r·sinψ/(1 + βμ) and light from far away arrives scaled
 * by g = 1/(1 + βμ). Traced back, it moves outward when μ + β > 0. Returns
 * null for light that would need negative energy (inside, looking down
 * past μ = −1/β): it can only have come from the hole.
 */
export function launchFalling(
  pos: V3,
  dir: V3,
  beta: number,
): { vel: V3; g: number } | null {
  const r = length(pos);
  const n: V3 = [pos[0] / r, pos[1] / r, pos[2] / r];
  const mu = dot(dir, n);
  if (1 + beta * mu < 0.02) return null;
  const k = 1 / (1 + beta * mu);
  const side: V3 = [dir[0] - mu * n[0], dir[1] - mu * n[1], dir[2] - mu * n[2]];
  const across = length(side) * k;
  const out = Math.sqrt(Math.max(1 - across * across * (1 - 2 / r), 0));
  const sign = mu + beta >= 0 ? 1 : -1;
  return {
    vel: [
      sign * out * n[0] + side[0] * k,
      sign * out * n[1] + side[1] * k,
      sign * out * n[2] + side[2] * k,
    ],
    g: k,
  };
}

export type Trace = {
  captured: boolean;
  /** Closest approach to the centre. */
  rMin: number;
  /** Direction of travel when it escaped (unit vector). */
  out: V3;
  steps: number;
};

/** Follow a ray from `pos` (camera) with launch velocity `vel`. */
export function trace(
  pos0: V3,
  vel0: V3,
  { stepScale = 1, maxSteps = 300 } = {},
): Trace {
  let pos = pos0;
  let vel = vel0;
  const hv = cross(pos, vel);
  const h2 = dot(hv, hv);
  const escape = Math.max(length(pos0) + 6, 60);
  let rMin = 1e4;
  let steps = 0;
  const accel = (p: V3): V3 => {
    const r = length(p);
    const k = (-3 * h2) / r ** 5;
    return [k * p[0], k * p[1], k * p[2]];
  };
  for (; steps < maxSteps; steps += 1) {
    const r = length(pos);
    rMin = Math.min(rMin, r);
    // Into the horizon going inward. A ray from a camera inside starts out
    // through it, going outward.
    if (r < HORIZON && dot(pos, vel) < 0)
      return { captured: true, rMin, out: [0, 0, 0], steps };
    if (r > escape && dot(pos, vel) > 0) break;
    const speed = length(vel);
    const dt =
      Math.min(3, Math.max(0.012, 0.05 * stepScale * (r - 1.6))) /
      Math.max(speed, 1);
    const a = accel(pos);
    const half: V3 = [
      vel[0] + 0.5 * dt * a[0],
      vel[1] + 0.5 * dt * a[1],
      vel[2] + 0.5 * dt * a[2],
    ];
    const next: V3 = [
      pos[0] + dt * half[0],
      pos[1] + dt * half[1],
      pos[2] + dt * half[2],
    ];
    const an = accel(next);
    vel = [
      half[0] + 0.5 * dt * an[0],
      half[1] + 0.5 * dt * an[1],
      half[2] + 0.5 * dt * an[2],
    ];
    pos = next;
  }
  const speed = length(vel) || 1;
  return {
    captured: false,
    rMin,
    out: [vel[0] / speed, vel[1] / speed, vel[2] / speed],
    steps,
  };
}

const SQRT3 = Math.sqrt(3);
const X0 = Math.sqrt(ISCO);
/** Page–Thorne flux at its peak (r ≈ 9.551): the normaliser below. */
export const PAGE_THORNE_PEAK_R = 9.551;

/**
 * Page–Thorne (Novikov–Thorne) flux from a thin disk around a Schwarzschild
 * hole, normalised to 1 at its peak: zero at the ISCO, peaking near 9.55M,
 * and falling to the Newtonian (1 − √(6/r))/r³ far out.
 *   F ∝ [x − x0 − (√3/2) ln((x − √3)(x0 + √3) / ((x0 − √3)(x + √3)))]
 *       / (r^{5/2} (r − 3)),   x = √r, x0 = √6
 */
export function pageThorneFlux(r: number): number {
  if (r <= ISCO) return 0;
  const x = Math.sqrt(r);
  const L =
    x -
    X0 -
    (SQRT3 / 2) *
      Math.log(((x - SQRT3) * (X0 + SQRT3)) / ((X0 - SQRT3) * (x + SQRT3)));
  return Math.max((L / (r ** 2.5 * (r - 3))) * PAGE_THORNE_NORM, 0);
}
export const PAGE_THORNE_NORM = 8726.81;
