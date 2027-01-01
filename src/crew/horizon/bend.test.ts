import { describe, expect, it } from "vitest";
import { B_CRIT, buildBend, followToSky, radiusAt, skyAt, START } from "./bend";

/** The same ray followed in very small steps: its distance from the hole when
 *  it has gone `chi` round it, or null once it has fallen in or got away. */
function closely(b: number, chi: number): number | null {
  let [x, z, vx, vz] = [b, -START, 0, 1];
  let gone = Math.atan2(b, START);
  const pull = (r: number) => (-3 * b * b) / r ** 5;
  for (let i = 0; i < 400_000; i += 1) {
    const r = Math.hypot(x, z);
    if (r < 2 || r > 90) return null;
    const dt = Math.min(0.05, 0.002 * r);
    const hx = vx + 0.5 * dt * pull(r) * x;
    const hz = vz + 0.5 * dt * pull(r) * z;
    const nx = x + dt * hx;
    const nz = z + dt * hz;
    const nr = Math.hypot(nx, nz);
    const turn = Math.asin((nx * -z - x * -nz) / (nr * r));
    if (gone + turn >= chi) return r + ((nr - r) * (chi - gone)) / turn;
    gone += turn;
    vx = hx + 0.5 * dt * pull(nr) * nx;
    vz = hz + 0.5 * dt * pull(nr) * nz;
    x = nx;
    z = nz;
  }
  return null;
}

describe("the table of bent light", () => {
  it("puts the disk where following the ray puts it", () => {
    let met = 0;
    for (const b of [1, 3, 4.9, 5.1, 5.3, 5.8, 7, 9.5, 12, 15])
      for (const chi of [0.4, 0.9, 1.6, 2.4, 3.3, 4.2, 5.1]) {
        const r = closely(b, chi);
        if (r === null || r < 6 || r > 15) continue;
        met += 1;
        expect(
          Math.abs(radiusAt(b, chi) - r),
          `b ${b}, angle ${chi}`,
        ).toBeLessThan(0.05);
      }
    expect(met).toBeGreaterThan(12);
  });

  it("knows what falls in", () => {
    // A turn and a half round, a ray inside the edge is in the hole and one
    // outside it is away.
    for (const b of [2, 4, 5.1])
      expect(radiusAt(b, Math.PI * 1.9)).toBeCloseTo(2, 1);
    for (const b of [5.4, 7, 12])
      expect(radiusAt(b, Math.PI * 2.8)).toBeGreaterThan(1000);
    expect(followToSky(B_CRIT - 0.02).forward).toBeLessThan(0);
  });

  it("moves the sky as far as following the ray does", () => {
    // (Nearer the edge than 6.9 the sky arrives edge-on, and isn't drawn.)
    for (const b of [6.9, 7.5, 9, 12.3, 20, 33, 60, 150]) {
      const exact = followToSky(b, 0.2);
      expect(Math.abs(skyAt(b).x - exact.x), `b ${b}`).toBeLessThan(0.05);
    }
    // The Einstein ring: straight behind the hole, seen about 2.6 shadows out.
    expect(skyAt(B_CRIT * 2.4).x).toBeLessThan(0);
    expect(skyAt(B_CRIT * 2.8).x).toBeGreaterThan(0);
  });

  it("is ready before anyone could notice, and made once", () => {
    const from = performance.now();
    const first = buildBend();
    expect(performance.now() - from).toBeLessThan(150);
    expect(buildBend()).toBe(first);
  });
});
