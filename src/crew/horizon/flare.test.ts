import { describe, expect, it } from "vitest";
import { createFlares } from "./flare";

describe("flares round the hole", () => {
  it("come by themselves, brighten, and are gone", () => {
    const flares = createFlares(5);
    expect(flares.at(1)[2]).toBe(0);
    expect(flares.at(5)[2]).toBe(0);
    expect(flares.at(5.5)[2]).toBeGreaterThan(1);
    expect(flares.at(13)[2]).toBe(0);
    flares.at(18);
    expect(flares.at(18.6)[2]).toBeGreaterThan(1);
  });

  it("answer a touch, brighter, and put off the next by itself", () => {
    const flares = createFlares(5);
    flares.strike(4);
    expect(flares.at(4.4)[2]).toBeGreaterThan(2.5);
    expect(flares.at(12)[2]).toBe(0);
  });
});
