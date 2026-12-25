import { describe, expect, it } from "vitest";
import { turnTo } from "./SolarSystem";

const FRONT = Math.PI / 2;
const round = (angle: number) =>
  Math.round((((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 1e6);

describe("the account's planets", () => {
  it("bring the chosen one to the front", () => {
    for (let index = 0; index < 5; index += 1) {
      const turned = turnTo(0.7, index, 5);
      expect(round(turned + (index * Math.PI * 2) / 5)).toBe(round(FRONT));
    }
  });

  it("go the short way round, wherever they were left", () => {
    for (const from of [-40, -3, 0, 2, 97])
      for (let index = 0; index < 4; index += 1)
        expect(Math.abs(turnTo(from, index, 4) - from)).toBeLessThanOrEqual(
          Math.PI + 1e-9,
        );
  });

  it("stay put once they are there", () => {
    const there = turnTo(3, 2, 5);
    expect(turnTo(there, 2, 5)).toBeCloseTo(there);
  });
});
