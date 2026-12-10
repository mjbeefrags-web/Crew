import { describe, expect, it } from "vitest";
import {
  launch,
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
