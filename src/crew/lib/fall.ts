/**
 * Falling into a Schwarzschild black hole: the numbers behind the page
 * change (shell/PageCurtain.tsx, lib/pull.ts). Units: r_s = c = 1, so
 * radii are in Schwarzschild radii and times in r_s / c.
 *
 * Two falls, both radial and from rest:
 *
 * - The page, watched from far away. In the faller's own (proper) time it
 *   crosses the horizon in a finite time; in a distant clock's time it
 *   never does. It slows, freezes at r_s, and its light is redshifted to
 *   nothing: g = f / (E + sqrt(1/r - 1/R)), f = 1 - 1/r, E = sqrt(1 - 1/R)
 *   (a radial photon leaving a radially infalling emitter, seen at rest at
 *   infinity). Its clock runs at dtau/dt = f / E: it stops.
 * - The camera, falling after it. The sky it can still see shrinks to the
 *   escape cone, half-angle psi with sin psi = (3 sqrt 3 / 2)(1/r) sqrt(f)
 *   (around the outward direction inside the photon sphere, r < 1.5); the
 *   rest is the hole's shadow. At r = 1 the cone closes: all dark.
 *
 * Free fall from rest at R, the cycloid: r = (R / 2)(1 + cos eta),
 * tau = sqrt(R^3 / 4)(eta + sin eta), dt/dtau = E / f.
 */

export const f = (r: number) => 1 - 1 / r;
export const energy = (R: number) => Math.sqrt(1 - 1 / R);

/** The faller's clock rate as a distant clock sees it, at r, from rest at R. */
export const clockRate = (r: number, R: number) => f(r) / energy(R);

/** Frequency seen far away over frequency emitted (1 / (1 + z)). */
export function shift(r: number, R: number) {
  const fall = Math.sqrt(Math.max(0, 1 / r - 1 / R));
  return Math.max(0, f(r)) / (energy(R) + fall);
}

/** Half-angle of the hole's shadow on the sky, seen from r (radians, 0..pi). */
export function shadowAngle(r: number) {
  if (r <= 1) return Math.PI;
  const k = Math.min(1, ((3 * Math.sqrt(3)) / 2) * (1 / r) * Math.sqrt(f(r)));
  const cone = Math.asin(k);
  return r >= 1.5 ? cone : Math.PI - cone;
}

/** Tidal stretch per unit length along the radius, relative to r = 1: 1/r^3. */
export const tide = (r: number) => 1 / r ** 3;

/** Cycloid parameter at the horizon, falling from rest at R. */
const etaHorizon = (R: number) => Math.acos(2 / R - 1);
const radiusAt = (eta: number, R: number) => (R / 2) * (1 + Math.cos(eta));
const properAt = (eta: number, R: number) =>
  Math.sqrt(R ** 3 / 4) * (eta + Math.sin(eta));

/** The camera at a share s (0..1) of its proper time to the horizon. */
export function cameraRadius(s: number, R: number) {
  const target = Math.min(1, Math.max(0, s)) * properAt(etaHorizon(R), R);
  // Newton on tau(eta) = target; tau is increasing on [0, eta_h].
  let eta = etaHorizon(R) * Math.min(1, Math.max(0, s));
  for (let i = 0; i < 24; i += 1) {
    const slope = Math.sqrt(R ** 3 / 4) * (1 + Math.cos(eta));
    const next = eta - (properAt(eta, R) - target) / Math.max(1e-9, slope);
    eta = Math.min(etaHorizon(R), Math.max(0, next));
  }
  return radiusAt(eta, R);
}

export type FallSample = {
  /** Distant observer's time. */
  t: number;
  r: number;
  /** The faller's own time. */
  tau: number;
};

/**
 * The page's fall in a distant clock's time, from rest at R down to
 * r = 1 + stop: (t, r, tau) along the cycloid, t by Simpson's rule on
 * dt/deta = (E / f) dtau/deta. t grows without bound as stop -> 0.
 */
export function fallTable(R: number, stop = 1e-4, steps = 2000): FallSample[] {
  const E = energy(R);
  // Where r = 1 + stop: cos(eta) = 2(1 + stop) / R - 1.
  const end = Math.acos((2 * (1 + stop)) / R - 1);
  const rate = (eta: number) =>
    (E / f(radiusAt(eta, R))) * Math.sqrt(R ** 3 / 4) * (1 + Math.cos(eta));
  const table: FallSample[] = [{ t: 0, r: R, tau: 0 }];
  // Finer near the horizon, where dt/deta blows up: eta = end * (1 - (1 - u)^2).
  let t = 0;
  let previous = 0;
  for (let i = 1; i <= steps; i += 1) {
    const u = i / steps;
    const eta = end * (1 - (1 - u) ** 2);
    const mid = (previous + eta) / 2;
    t += ((eta - previous) / 6) * (rate(previous) + 4 * rate(mid) + rate(eta));
    table.push({ t, r: radiusAt(eta, R), tau: properAt(eta, R) });
    previous = eta;
  }
  return table;
}

/** The table at distant time t (linear between samples; frozen past the end). */
export function sampleAt(table: FallSample[], t: number): FallSample {
  if (t <= 0) return table[0]!;
  const last = table[table.length - 1]!;
  if (t >= last.t) return last;
  let lo = 0;
  let hi = table.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const a = table[lo]!;
  const b = table[hi]!;
  const k = (t - a.t) / (b.t - a.t || 1);
  return { t, r: a.r + (b.r - a.r) * k, tau: a.tau + (b.tau - a.tau) * k };
}
