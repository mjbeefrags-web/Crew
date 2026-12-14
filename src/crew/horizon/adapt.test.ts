import { describe, expect, it } from "vitest";

import { createResolutionControl } from "./adapt";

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
    for (let i = 0; i < 100; i++) control.observe(400, TARGET);
    expect(control.scale).toBe(1);
  });
});
