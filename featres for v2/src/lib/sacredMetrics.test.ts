import { describe, expect, it } from "vitest";
import {
  ANGLES,
  DURATIONS,
  FIBONACCI,
  PHI,
  PHI_INVERSE,
  PHI_SQUARED,
  PLATONIC,
  POLYCHORA_COUNTS,
  SQRT2,
  SQRT3,
  SQRT5,
  goldenScale,
} from "./sacredMetrics";
import { POLYCHORA } from "./sacredGeometry";

describe("constant definitions", () => {
  it("matches the closed forms", () => {
    expect(PHI).toBeCloseTo((1 + Math.sqrt(5)) / 2, 12);
    expect(PHI).toBeCloseTo(1.6180339887, 10);
    expect(PHI_INVERSE).toBeCloseTo(PHI - 1, 12);
    expect(PHI_SQUARED).toBeCloseTo(PHI + 1, 12);
    expect(PHI * PHI_INVERSE).toBeCloseTo(1, 12);
    expect(SQRT2).toBeCloseTo(1.4142135624, 10);
    expect(SQRT3).toBeCloseTo(1.7320508076, 10);
    expect(SQRT5).toBeCloseTo(2.2360679775, 10);
  });

  it("uses the golden angle 360/φ²", () => {
    expect(ANGLES.golden).toBeCloseTo(360 / (PHI * PHI), 5);
  });
});

describe("ladders", () => {
  it("is a real Fibonacci sequence", () => {
    expect([...FIBONACCI]).toEqual([3, 5, 8, 13, 21, 34, 55, 89]);
    for (let index = 2; index < FIBONACCI.length; index += 1) {
      expect(FIBONACCI[index]).toBe(
        FIBONACCI[index - 1] + FIBONACCI[index - 2],
      );
    }
  });

  it("takes every duration from the Fibonacci series", () => {
    // The spacing scale stops at 89; the durations continue the same series.
    const series = [
      3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584,
    ];
    series.forEach((value, index) => {
      if (index > 1) expect(value).toBe(series[index - 1] + series[index - 2]);
    });
    const durations = Object.values(DURATIONS);
    expect(durations).toEqual([144, 233, 377, 610, 987, 1597, 2584]);
    for (const value of durations) expect(series).toContain(value);
  });

  it("nests lengths by 1/φ", () => {
    const [first, second, third] = goldenScale(100, 3);
    expect(first).toBeCloseTo(100, 9);
    expect(second).toBeCloseTo(100 / PHI, 9);
    expect(third).toBeCloseTo(100 / (PHI * PHI), 9);
    expect(second / third).toBeCloseTo(PHI, 9);
  });
});

describe("polyhedron counts", () => {
  it("satisfies Euler's formula V − E + F = 2 for the Platonic solids", () => {
    for (const solid of Object.values(PLATONIC)) {
      expect(solid.V - solid.E + solid.F).toBe(2);
    }
    expect(PLATONIC.dodecahedron).toEqual({ V: 20, E: 30, F: 12 });
    expect(PLATONIC.icosahedron).toEqual({ V: 12, E: 30, F: 20 });
  });

  it("matches the polytopes the ring actually draws", () => {
    for (const id of ["8-cell", "16-cell", "24-cell"] as const) {
      expect(POLYCHORA_COUNTS[id].V).toBe(POLYCHORA[id].vertices.length);
      expect(POLYCHORA_COUNTS[id].E).toBe(POLYCHORA[id].edges.length);
    }
    // Euler characteristic of every convex 4-polytope is 0: V − E + F − C.
    for (const counts of Object.values(POLYCHORA_COUNTS)) {
      expect(counts.V - counts.E + counts.F - counts.C).toBe(0);
    }
  });
});
