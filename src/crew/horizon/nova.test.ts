import { describe, expect, it } from "vitest";
import { createNovas, phase, REST } from "./nova";

const blast = (key: object) =>
  ({ key, reach: 300, colour: [1, 0.5, 0.2], power: 1 }) as const;

describe("supernovas", () => {
  it("never flash more than twice a second, however fast the pointer moves", () => {
    const novas = createNovas(4, () => 0.5);
    let lit = 0;
    for (let i = 0; i < 60; i += 1) {
      if (novas.ignite(blast({}))) lit += 1;
      novas.step(1 / 60);
    }
    expect(lit).toBeLessThanOrEqual(1 / REST);
  });

  it("burn on while pointed at, then spread out and are gone", () => {
    const novas = createNovas(4);
    const piece = {};
    novas.ignite(blast(piece));
    for (let i = 0; i < 300; i += 1) novas.step(1 / 60);
    expect(novas.ignite(blast(piece))).toBe(true);
    expect(novas.blasts).toHaveLength(1);
    const held = phase(novas.blasts[0]!);
    expect(held.strength).toBeGreaterThan(0.4);
    novas.release(piece);
    for (let i = 0; i < 48; i += 1) novas.step(1 / 60);
    const going = phase(novas.blasts[0]!);
    expect(going.radius).toBeGreaterThan(held.radius);
    expect(going.strength).toBeLessThan(held.strength);
    for (let i = 0; i < 60; i += 1) novas.step(1 / 60);
    expect(novas.blasts).toHaveLength(0);
  });

  it("keep to their limit, letting the one no longer pointed at go first", () => {
    const novas = createNovas(2);
    const [a, b, c] = [{}, {}, {}];
    novas.ignite(blast(a));
    novas.step(REST);
    novas.ignite(blast(b));
    novas.release(b);
    novas.step(REST);
    novas.ignite(blast(c));
    expect(novas.blasts.map((item) => item.key)).toEqual([a, c]);
  });
});
