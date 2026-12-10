import { describe, expect, it } from "vitest";
import { pullFrames } from "./pullIn";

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
