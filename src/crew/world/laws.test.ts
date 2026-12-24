import { describe, expect, it } from "vitest";
import {
  beat,
  blink,
  CHANNELS,
  GAZE,
  HINTS,
  LAWS,
  pace,
  pop,
  spring,
  TEMPO,
} from "./laws";
import cut from "./scenes.json";

describe("the five laws", () => {
  it("gives every world its own law and something to try", () => {
    expect(Object.keys(LAWS).sort()).toEqual(Object.keys(cut).sort());
    expect(new Set(Object.values(LAWS)).size).toBe(5);
    for (const law of Object.values(LAWS)) expect(HINTS[law]).toBeTruthy();
  });

  it("runs the hourglass on, to a stop and back, but on overall", () => {
    let clock = 0;
    let low = 1;
    for (let t = 0; t < 26; t += 0.02) {
      const rate = pace("time", t);
      low = Math.min(low, rate);
      clock += rate * 0.02;
      expect(Math.abs(rate - pace("time", t + 0.02))).toBeLessThan(0.05);
    }
    expect(low).toBeLessThan(-1);
    expect(clock).toBeGreaterThan(0);
    expect(pace("eyes", 18)).toBe(1);
  });

  it("beats only in the Signal Sea, later the nearer you are", () => {
    expect(beat("beat", 1 / TEMPO)).toBeCloseTo(1, 3);
    expect(beat("beat", 0.5 / TEMPO)).toBeLessThan(0.2);
    expect(beat("beat", 1.5 / TEMPO, 0.5)).toBeCloseTo(1, 3);
    expect(beat("time", 1)).toBe(0);
  });

  it("springs and settles, pops open past full, and blinks briefly", () => {
    expect(spring(-1)).toBe(0);
    expect(Math.abs(spring(0.1))).toBeGreaterThan(0.3);
    expect(spring(2)).toBe(0);
    expect(pop(9, 7)).toBe(0);
    expect(pop(6, 7)).toBe(1);
    expect(pop(6.4, 7)).toBeGreaterThan(1);
    let shut = 0;
    for (let t = 0; t < 60; t += 0.01) shut += blink(t, 1.3) > 0.5 ? 0.01 : 0;
    expect(shut).toBeGreaterThan(0.5);
    expect(shut).toBeLessThan(4);
  });

  it("knows the gaze and the channels by the names in the cut", () => {
    for (const name of Object.keys(cut["mind-02"].cutouts))
      if (name.startsWith("eye-")) expect(GAZE[name]).toBeDefined();
    for (const name of CHANNELS)
      expect(name in cut["mind-03"].cutouts).toBe(true);
  });
});
