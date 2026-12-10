import { describe, expect, it } from "vitest";
import {
  cubicBezier,
  FALL,
  flight,
  flightTransform,
  knots,
  pullFrames,
  RISE,
} from "./orbit";

const SIZE = { width: 1280, height: 800 };
const fall = () => flight(FALL, SIZE, { start: true, end: false });
const rise = () => flight(RISE, SIZE, { start: false, end: true });

describe("the flight round the hole", () => {
  it("starts with the page at rest and ends inside the hole", () => {
    const frames = fall();
    expect(frames[0]).toMatchObject({
      offset: 0,
      x: 0,
      y: 0,
      z: 0,
      opacity: 1,
    });
    expect(Math.abs(frames[0]!.ry)).toBeLessThan(4);
    const last = frames.at(-1)!;
    expect(last.offset).toBe(1);
    expect(last.x).toBeCloseTo(0, 6);
    expect(last.z).toBeCloseTo(-2400, 6);
    expect(last.opacity).toBe(0);
  });

  it("goes corner to corner, through the horizon once, then in", () => {
    const frames = fall();
    const t = knots(FALL);
    const near = (u: number) =>
      frames.reduce((best, frame) =>
        Math.abs(frame.offset - u) < Math.abs(best.offset - u) ? frame : best,
      );
    const right = near(t[1]!);
    const topLeft = near(t[2]!);
    const bottomRight = near(t[3]!);
    const left = near(t[4]!);
    const dive = near(t[5]!);
    const top = near(t[6]!);
    expect(right.x).toBeGreaterThan(250);
    expect(topLeft.x).toBeLessThan(-250);
    expect(topLeft.y).toBeLessThan(-120);
    expect(bottomRight.x).toBeGreaterThan(200);
    expect(bottomRight.y).toBeGreaterThan(120);
    expect(left.x).toBeLessThan(-250);
    expect(dive.z).toBeLessThan(-1000);
    expect(dive.opacity).toBeLessThan(0.3);
    expect(top.y).toBeLessThan(-150);
    expect(top.opacity).toBeGreaterThan(0.9);
  });

  it("is paced by Kepler: legs near the hole are quicker", () => {
    const t = knots(FALL);
    const legs = t.slice(1).map((value, i) => value - t[i]!);
    // Wide swings take longer than the dive through the horizon and the
    // spit back out.
    expect(legs[1]!).toBeGreaterThan(legs[4]! * 2);
    expect(legs[2]!).toBeGreaterThan(legs[5]! * 2);
    expect(t[0]).toBe(0);
    expect(t.at(-1)).toBe(1);
  });

  it("moves smoothly: no jumps between frames, and never lurches at you", () => {
    for (const frames of [fall(), rise()]) {
      for (let i = 1; i < frames.length; i += 1) {
        const a = frames[i - 1]!;
        const b = frames[i]!;
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(80);
        expect(Math.abs(b.ry - a.ry)).toBeLessThan(12);
      }
    }
    // Depth never comes closer than the closest point planned.
    expect(Math.max(...fall().map((f) => f.z))).toBeLessThanOrEqual(90.5);
    expect(Math.max(...rise().map((f) => f.z))).toBeLessThanOrEqual(60.5);
  });

  it("arrives out of the hole and comes to rest", () => {
    const frames = rise();
    expect(frames[0]!.opacity).toBe(0);
    expect(frames[0]!.z).toBeCloseTo(-1800, 6);
    const last = frames.at(-1)!;
    expect(last).toMatchObject({ x: 0, y: 0, z: 0, opacity: 1 });
    expect(Math.abs(last.ry)).toBeLessThan(0.5);
    expect(Math.abs(last.rx)).toBeLessThan(0.5);
  });

  it("writes a transform the compositor can run", () => {
    expect(flightTransform(fall()[0]!)).toMatch(
      /^perspective\(1000px\) translate3d\(0px, 0px, 0px\) rotateY\(-?[\d.]+deg\) rotateX\(-?[\d.]+deg\)$/,
    );
  });

  it("bakes CSS easings into keyframes exactly", () => {
    const linear = cubicBezier(0, 0, 1, 1);
    for (const t of [0, 0.1, 0.5, 0.9, 1]) expect(linear(t)).toBeCloseTo(t, 6);
    expect(cubicBezier(0.25, 0.1, 0.25, 1)(0.5)).toBeCloseTo(0.8024, 3);
  });
});

describe("the pull into the hole", () => {
  const read = (transform: string) => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(transform);
    return m ? [Number(m[1]), Number(m[2])] : [0, 0];
  };

  it("starts at rest and ends at the hole, gone", () => {
    const frames = pullFrames({ x: 300, y: -200 }, "in", 1);
    expect(read(frames[0]!.transform)).toEqual([0, 0]);
    expect(frames[0]!.opacity).toBe(1);
    const [x, y] = read(frames.at(-1)!.transform);
    expect(x).toBeCloseTo(300, 0);
    expect(y).toBeCloseTo(-200, 0);
    expect(frames.at(-1)!.opacity).toBe(0);
  });

  it("trembles a little first, then falls ever faster", () => {
    const frames = pullFrames({ x: 400, y: 0 }, "in", 2);
    const xs = frames.map((frame) => read(frame.transform)[0]!);
    // The tremor stays small while the piece is still near where it was.
    for (const x of xs.slice(0, 10)) expect(Math.abs(x)).toBeLessThan(40);
    // Later steps cover more ground than earlier ones.
    const late = xs[40]! - xs[36]!;
    const mid = xs[24]! - xs[20]!;
    expect(late).toBeGreaterThan(mid);
  });

  it("comes out from the hole's side and comes to rest", () => {
    const frames = pullFrames({ x: -100, y: 120 }, "out", 3);
    expect(frames[0]!.opacity).toBe(0);
    const [x, y] = read(frames[0]!.transform);
    expect(x).toBeLessThan(0);
    expect(y).toBeGreaterThan(0);
    expect(frames.at(-1)!).toMatchObject({ transform: "none", opacity: 1 });
  });
});
