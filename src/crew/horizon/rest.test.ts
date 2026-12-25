import { describe, expect, it } from "vitest";
import { createRest, restsOf } from "./rest";

/** The flight's six stops (Voyage.tsx, CAPTIONS). */
const HOLDS = restsOf([
  { from: 0.034, to: 0.15 },
  { from: 0.17, to: 0.33 },
  { from: 0.35, to: 0.51 },
  { from: 0.53, to: 0.69 },
  { from: 0.71, to: 0.86 },
  { from: 0.88, to: 0.955 },
]);

const LAST = HOLDS[HOLDS.length - 1]![1];
const inHold = (at: number) =>
  HOLDS.some(([from, to]) => at >= from && at <= to);

describe("where the flight comes to rest", () => {
  it.each([1, -1])("ends on an art wherever you stop (going %i)", (way) => {
    for (let i = 3; i <= 196; i += 1) {
      const at = i / 200;
      const rest = createRest(HOLDS);
      rest.scrolled(at - way * 0.004, 0);
      rest.scrolled(at, 10);
      expect(rest.settled(100)).toBe(at);
      expect(inHold(rest.settled(1000)), `stopped at ${at}`).toBe(true);
    }
  });

  it("never goes backwards while you keep scrolling the same way", () => {
    for (const way of [1, -1]) {
      const rest = createRest(HOLDS);
      let now = 0;
      let was = way > 0 ? 0 : 1;
      rest.scrolled(was, now);
      for (let i = 0; i < 60; i += 1) {
        now += 1000;
        const raw = way > 0 ? i / 60 : 1 - i / 60;
        rest.scrolled(raw, now);
        const at = rest.settled(now + 900);
        // Past the horizon it waits at the edge, short of the way out.
        if (raw < LAST) expect((at - was) * way).toBeGreaterThanOrEqual(-1e-9);
        was = at;
      }
    }
  });

  it("turns back at once when you do", () => {
    const rest = createRest(HOLDS);
    const gap = (HOLDS[0]![1] + HOLDS[1]![0]) / 2;
    rest.scrolled(gap, 0);
    expect(rest.settled(1000)).toBe(HOLDS[1]![0]);
    expect(rest.scrolled(gap - 0.01, 1100)).toBe(gap - 0.01);
  });

  it("stays at the very start and lets you out at the end", () => {
    const rest = createRest(HOLDS);
    expect(rest.scrolled(0.005, 0)).toBe(0.005);
    expect(rest.settled(5000)).toBe(0.005);
    rest.scrolled(0.99, 6000);
    expect(rest.settled(9000)).toBe(0.99);
  });
});
