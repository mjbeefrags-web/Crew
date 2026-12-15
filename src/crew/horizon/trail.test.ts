import { describe, expect, it } from "vitest";
import { openShutter, SHUTTER, turnBetween, type Shot } from "./trail";
import type { Camera, Vec3 } from "./voyageGl";

const spin = ([x, y, z]: Vec3, angle: number): Vec3 => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
  z,
];
const START: Camera = {
  position: [20, 0, 0],
  forward: [-1, 0, 0],
  right: [0, 1, 0],
  up: [0, 0, 1],
  tanHalf: 0.5,
  distance: 20,
  hole: [0, 0],
};
/** Carried round the hole by `angle`, still facing it. */
const orbited = (angle: number): Camera => ({
  ...START,
  position: spin(START.position, angle),
  forward: spin(START.forward, angle),
  right: spin(START.right, angle),
});

describe("star trails", () => {
  it("are as long on a fast screen as on a slow one", () => {
    const speed = 1.5; // radians a second
    const trail = (hertz: number) => {
      const shots: Shot[] = [];
      let angle = 0;
      for (let frame = 0; frame < hertz / 2; frame += 1) {
        const at = frame / hertz;
        const now = orbited(speed * at);
        const { then, stretch } = openShutter(shots, now, at);
        angle = turnBetween(then, now, stretch).orbit[2];
      }
      return angle;
    };
    for (const hertz of [30, 60, 120, 165])
      expect(trail(hertz)).toBeCloseTo(speed * SHUTTER, 2);
  });

  it("start afresh after a pause instead of smearing across it", () => {
    const shots: Shot[] = [];
    openShutter(shots, orbited(0), 0);
    const now = orbited(2);
    const { then } = openShutter(shots, now, 5);
    expect(then).toBe(now);
  });

  it("tell flying round the hole from looking elsewhere", () => {
    const flown = turnBetween(START, orbited(0.05));
    expect(flown.orbit[2]).toBeCloseTo(0.05, 3);
    expect(Math.hypot(...flown.aim)).toBeLessThan(1e-3);

    const glanced = turnBetween(START, {
      ...START,
      forward: spin(START.forward, 0.05),
      right: spin(START.right, 0.05),
    });
    expect(Math.hypot(...glanced.orbit)).toBe(0);
    expect(glanced.aim[2]).toBeCloseTo(0.05, 3);
  });
});
