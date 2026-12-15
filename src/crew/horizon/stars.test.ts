import { describe, expect, it } from "vitest";
import { lensStar } from "./stars";

describe("a star behind the hole", () => {
  it("stays where it is when far from the hole", () => {
    const far = lensStar(20);
    expect(far.outer).toBeCloseTo(20.05, 2);
    expect(far.outerGain).toBeCloseTo(1, 2);
    expect(far.innerGain).toBeLessThan(0.001);
  });

  it("splits in two on the Einstein ring as it passes behind", () => {
    const behind = lensStar(0.05);
    expect(behind.outer).toBeCloseTo(1, 1);
    expect(behind.inner).toBeCloseTo(1, 1);
    expect(behind.outerGain).toBeGreaterThan(5);
  });

  it("is never drawn nearer the hole than the ring by its main image", () => {
    for (const beta of [0, 0.2, 0.7, 1.5, 4])
      expect(lensStar(beta).outer).toBeGreaterThanOrEqual(1);
  });
});
