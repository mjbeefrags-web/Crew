import { beforeEach, describe, expect, it } from "vitest";

import { createResolutionControl, forgetDisplayPace } from "./adapt";

const TARGET = 1000 / 30;

/** Feed `ms` worth of frames, each `gap` ms apart; returns every decision. */
function run(
  control: ReturnType<typeof createResolutionControl>,
  ms: number,
  gap: number,
) {
  const decisions: string[] = [];
  for (let t = 0; t < ms; t += gap) {
    const decision = control.observe(gap, TARGET);
    if (decision) decisions.push(decision);
  }
  return decisions;
}

describe("the black hole's resolution control", () => {
  beforeEach(forgetDisplayPace);

  it("keeps full resolution while frames are on time", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    expect(run(control, 60_000, TARGET)).toEqual([]);
    expect(control.scale).toBe(1);
  });

  it("does not react to a short stutter", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    run(control, 800, 60);
    expect(control.scale).toBe(1);
  });

  it("steps down one notch at a time, not all the way at once", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    run(control, 2500, 50);
    expect(control.scale).toBe(0.75);
  });

  it("comes back to full resolution once the machine is free again", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    run(control, 2500, 50);
    expect(control.scale).toBeLessThan(1);
    run(control, 30_000, TARGET);
    expect(control.scale).toBe(1);
  });

  it("never steps above where it started", () => {
    const control = createResolutionControl({ start: 0.5, floor: 0.3 });
    run(control, 60_000, TARGET);
    expect(control.scale).toBe(0.5);
  });

  it("gives up only after sustained slowness at the lowest resolution", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    // A couple of busy spells: lower, but never the 2D fallback.
    expect(run(control, 2500, 50)).not.toContain("give-up");
    expect(run(control, 2500, 50)).not.toContain("give-up");
    // A machine that is simply too slow, for good.
    expect(run(control, 20_000, 60)).toContain("give-up");
  });

  it("ignores pauses (hidden tab, off screen)", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    for (let i = 0; i < 100; i++) {
      control.observe(400, TARGET);
      run(control, 500, TARGET);
    }
    expect(control.scale).toBe(1);
  });

  // iPhone Low Power Mode and Chrome's Energy Saver draw every page at 30 a
  // second. That is the screen's pace, not a slow machine.
  it("stays live and sharp when the device caps pages at 30 a second", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    const seen: string[] = [];
    for (let t = 0; t < 120_000; t += 33.4) {
      const decision = control.observe(33.4, 1000 / 45);
      if (decision) seen.push(decision);
    }
    expect(seen).not.toContain("give-up");
    expect(control.scale).toBe(1);
    // Learned once: it doesn't go soft and sharp over and over, and the
    // next hole on the site starts out knowing.
    expect(seen.length).toBeLessThanOrEqual(4);
    const next = createResolutionControl({ start: 1, floor: 0.55 });
    for (let t = 0; t < 20_000; t += 33.4)
      expect(next.observe(33.4, 1000 / 45)).toBeNull();
  });

  it("notices a machine that slows down again after the cap", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    for (let t = 0; t < 30_000; t += 33.4) control.observe(33.4, 1000 / 45);
    const seen: (string | null)[] = [];
    for (let t = 0; t < 30_000; t += 70)
      seen.push(control.observe(70, 1000 / 45));
    expect(seen).toContain("give-up");
  });

  it("keeps the lower resolution where it helps, without giving up", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    const seen: (string | null)[] = [];
    // The graphics chip is the limit: fewer pixels, faster frames.
    for (let i = 0; i < 3000; i++)
      seen.push(control.observe(20 + 28 * control.scale ** 2, 1000 / 60));
    expect(seen).not.toContain("give-up");
    expect(control.scale).toBeLessThan(1);
  });

  it("gives up on a machine that can only draw a few frames a second", () => {
    const control = createResolutionControl({ start: 1, floor: 0.55 });
    expect(run(control, 10_000, 300)).toContain("give-up");
  });
});
