import { describe, expect, it } from "vitest";
import {
  POLYCHORA,
  completeGraphPairs,
  flowerOfLife,
  fruitOfLife,
  nestedSquares,
  project4,
  rotate4,
  sriYantra,
  type Vec4,
} from "./sacredGeometry";

describe("regular 4-polytopes", () => {
  it("has the canonical vertex and edge counts", () => {
    // {4,3,3}, {3,3,4}, {3,4,3} from the standard polytope tables.
    expect(POLYCHORA["8-cell"].vertices).toHaveLength(16);
    expect(POLYCHORA["8-cell"].edges).toHaveLength(32);
    expect(POLYCHORA["16-cell"].vertices).toHaveLength(8);
    expect(POLYCHORA["16-cell"].edges).toHaveLength(24);
    expect(POLYCHORA["24-cell"].vertices).toHaveLength(24);
    expect(POLYCHORA["24-cell"].edges).toHaveLength(96);
  });

  it("keeps every vertex on its circumsphere", () => {
    // Tesseract corners sit at (±1,±1,±1,±1) → radius 2; the cross polytope
    // and the 24-cell are unit-edge normalised differently.
    const expected: Record<string, number> = {
      "8-cell": 2,
      "16-cell": 1,
      "24-cell": Math.SQRT2,
    };
    for (const polytope of Object.values(POLYCHORA)) {
      for (const vertex of polytope.vertices) {
        expect(Math.hypot(...vertex)).toBeCloseTo(expected[polytope.id], 9);
      }
    }
  });

  it("rotates inside 4D without changing any length", () => {
    const vertex: Vec4 = [0.3, -0.4, 0.5, 0.62];
    const turned = rotate4(vertex, [
      { a: 0, b: 3, angle: 1.1 },
      { a: 1, b: 2, angle: -0.7 },
    ]);
    expect(Math.hypot(...turned)).toBeCloseTo(Math.hypot(...vertex), 12);
  });

  it("projects points with larger w closer to the camera", () => {
    const near = project4([1, 0, 0, 1]);
    const far = project4([1, 0, 0, -1]);
    expect(near.x).toBeGreaterThan(far.x);
    expect(near.depth).toBeGreaterThan(far.depth);
  });
});

describe("plane constructions", () => {
  it("builds the 7-circle Seed and the 19-circle Flower of Life", () => {
    expect(flowerOfLife(1)).toHaveLength(7);
    expect(flowerOfLife(2)).toHaveLength(19);
  });

  it("builds the 13 Fruit-of-Life centres and Metatron's 78 chords", () => {
    const centres = fruitOfLife();
    expect(centres).toHaveLength(13);
    expect(completeGraphPairs(centres.length)).toHaveLength(78);
    // Six centres at radius 1 and six more at radius √3.
    const radii = centres
      .map(([x, y]) => Math.hypot(x, y))
      .sort((a, b) => a - b);
    expect(radii[0]).toBe(0);
    expect(radii[6]).toBeCloseTo(1, 9);
    expect(radii[12]).toBeCloseTo(Math.sqrt(3), 9);
  });

  it("draws nine Sri Yantra triangles with bases inside the circle", () => {
    const triangles = sriYantra();
    expect(triangles).toHaveLength(9);
    for (const triangle of triangles) {
      for (const [x, y] of triangle) {
        expect(Math.hypot(x, y)).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it("layers four squares at 45° to each other", () => {
    const squares = nestedSquares(4);
    expect(squares).toHaveLength(4);
    expect(squares[0]).toHaveLength(4);
  });
});
