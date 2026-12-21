import { describe, expect, it } from "vitest";
import {
  launch,
  launchFalling,
  launchMoving,
  pageThorneFlux,
  PAGE_THORNE_PEAK_R,
  trace,
  type V3,
} from "./geodesic";

/** A ray from a camera at radius r on the x axis, at angle `alpha` from
 *  straight at the hole (in the x–y plane). */
function rayAt(r: number, alpha: number) {
  const pos: V3 = [r, 0, 0];
  const dir: V3 = [-Math.cos(alpha), Math.sin(alpha), 0];
  return trace(pos, launch(pos, dir), { stepScale: 0.25, maxSteps: 20000 });
}

/** Angular radius of the shadow seen by a hovering observer at r:
 *  sin α = (3√3 / r) · √(1 − 2/r) (Synge 1966). */
const shadow = (r: number) =>
  Math.asin(Math.min(1, ((3 * Math.sqrt(3)) / r) * Math.sqrt(1 - 2 / r)));

describe("the ray tracer against Schwarzschild theory", () => {
  for (const r of [60, 20, 8, 4.5]) {
    it(`the shadow's edge from ${r}M sits where theory puts it`, () => {
      const edge = shadow(r);
      expect(rayAt(r, edge * 0.985).captured).toBe(true);
      expect(rayAt(r, edge * 1.015).captured).toBe(false);
    });
  }

  it("from 3M, on the photon sphere, the shadow fills half the sky", () => {
    expect(rayAt(3, (Math.PI / 2) * 0.97).captured).toBe(true);
    expect(rayAt(3, (Math.PI / 2) * 1.03).captured).toBe(false);
  });

  it("the hovering camera's ray has |x × v| = b and speed 1 at infinity", () => {
    const r = 5;
    const psi = 2.2; // from the outward radial
    const pos: V3 = [r, 0, 0];
    const v = launch(pos, [Math.cos(psi), Math.sin(psi), 0]);
    const b = (r * Math.sin(psi)) / Math.sqrt(1 - 2 / r);
    expect(r * v[1]).toBeCloseTo(b, 10);
    // v²/2 − h²/r³ is conserved; at infinity it is v∞²/2.
    const vInf2 = v[0] ** 2 + v[1] ** 2 - (2 * b * b) / r ** 3;
    expect(vInf2).toBeCloseTo(1, 10);
  });

  it("far from the hole, light bends by 4M/b + 15πM²/4b²", () => {
    const b = 40;
    const start: V3 = [-4000, b, 0];
    const out = trace(start, [1, 0, 0], { stepScale: 0.1, maxSteps: 200000 });
    const bend = Math.atan2(-out.out[1], out.out[0]);
    const theory = 4 / b + (15 * Math.PI) / (4 * b * b);
    // The ray starts at 4000M, not infinity: it misses ~2b/4000 of the bend.
    expect(bend).toBeGreaterThan(theory * 0.97);
    expect(bend).toBeLessThan(theory * 1.01);
  });
});

describe("the Page–Thorne disk", () => {
  it("is dark at the innermost stable orbit and peaks near 9.55M", () => {
    expect(pageThorneFlux(6)).toBe(0);
    expect(pageThorneFlux(PAGE_THORNE_PEAK_R)).toBeCloseTo(1, 3);
    expect(pageThorneFlux(9)).toBeLessThan(1);
    expect(pageThorneFlux(10.2)).toBeLessThan(1);
  });

  it("falls to the Newtonian profile far out", () => {
    const newtonian = (r: number) => (1 - Math.sqrt(6 / r)) / r ** 3;
    const ratio = (r: number) => pageThorneFlux(r) / newtonian(r);
    // The relativistic correction fades as r grows.
    expect(ratio(1e5) / ratio(1e6)).toBeGreaterThan(0.97);
    expect(ratio(100) / ratio(1e6)).toBeLessThan(0.92);
  });
});

/** Direction at `alpha` (radians) from straight at the hole, for a camera on
 *  the +x axis, turned toward +y. */
const at = (alpha: number): V3 => [-Math.cos(alpha), Math.sin(alpha), 0];
const DEG = Math.PI / 180;
/** The shadow's angular radius seen from radius r: the first angle from
 *  straight at the hole whose ray escapes. */
function shadowRadius(escapes: (alpha: number) => boolean) {
  for (let a = 0; a <= 180; a += 0.25) if (escapes(a * DEG)) return a;
  return 180;
}

describe("a moving camera", () => {
  it("at rest is the hovering camera", () => {
    const pos: V3 = [9, 0, 0];
    const dir = at(0.4);
    const { vel, doppler } = launchMoving(pos, dir, [0, 0, 0]);
    expect(vel).toEqual(launch(pos, dir));
    expect(doppler).toBe(1);
  });

  it("falling at the free-fall speed matches the falling frame", () => {
    const r = 4;
    const pos: V3 = [r, 0, 0];
    const beta = Math.sqrt(2 / r);
    for (const alpha of [0.2, 0.9, 1.6, 2.4]) {
      const moving = launchMoving(pos, at(alpha), [-beta, 0, 0]);
      const falling = launchFalling(pos, at(alpha), beta)!;
      // Same ray (same direction; the scale is the speed at infinity, 1).
      const a = trace(pos, moving.vel);
      const b = trace(pos, falling.vel);
      expect(a.captured).toBe(b.captured);
      if (!a.captured)
        a.out.forEach((x, i) => expect(x).toBeCloseTo(b.out[i]!, 2));
      // Same shift: the hovering blueshift times the Doppler.
      expect(moving.doppler / Math.sqrt(1 - 2 / r)).toBeCloseTo(falling.g, 6);
    }
  });

  it("falling in, the shadow never swallows the sky: about 42° across the horizon", () => {
    const hovering = shadowRadius(
      (a) => !trace([2.01, 0, 0], launch([2.01, 0, 0], at(a))).captured,
    );
    const falling = shadowRadius((a) => {
      const ray = launchFalling([2.0001, 0, 0], at(a), Math.sqrt(2 / 2.0001));
      return ray !== null && !trace([2.0001, 0, 0], ray.vel).captured;
    });
    // (The hovering launch holds its lapse above √0.02, so ~160° here.)
    expect(hovering).toBeGreaterThan(155);
    expect(falling).toBeGreaterThan(38);
    expect(falling).toBeLessThan(46);
  });

  it("crossing the horizon, the sky straight behind arrives at half its frequency", () => {
    const ray = launchFalling([2, 0, 0], [1, 0, 0], 1)!;
    expect(ray.g).toBeCloseTo(0.5, 6);
  });

  it("inside the horizon, the sky is still above and the hole below", () => {
    const pos: V3 = [1.2, 0, 0];
    const beta = Math.sqrt(2 / 1.2);
    const up = launchFalling(pos, [1, 0, 0], beta)!;
    expect(trace(pos, up.vel).captured).toBe(false);
    expect(launchFalling(pos, [-1, 0, 0], beta)).toBeNull();
    // Rays that would wind round the photon sphere turn back in: dark.
    const wide = launchFalling(pos, at(41.5 * DEG), beta)!;
    expect(trace(pos, wide.vel).captured).toBe(true);
  });
});
