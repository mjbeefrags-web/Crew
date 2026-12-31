import { describe, expect, it } from "vitest";
import type { Product } from "../../domain/product";
import { leadColour } from "../lib/lead";
import { createRail, hangAll, placeAt, WIDE, PHONE } from "./line";

const COLOURS = [
  "Black",
  "White",
  "Deep Red",
  "Petrol Blue",
  "Chocolate Brown",
];
const piece = (n: number, colours = COLOURS) =>
  ({
    id: `p${n}`,
    slug: `mind-0${n}-psychedelic-hoodie`,
    name: `Piece ${n}`,
    colors: colours.map((name) => ({ name, value: "#000000" })),
    sizes: ["M"],
    available: true,
    price: 1000,
  }) as unknown as Product;
const five = [1, 2, 3, 4, 5].map((n) => piece(n));

/** Run it until it stops, as the page's frames would. */
const settle = (rail: ReturnType<typeof createRail>) => {
  let frames = 0;
  while (rail.step(1 / 60) && frames < 1000) frames += 1;
  return frames;
};

describe("what hangs on the rail", () => {
  it("hangs every hoodie in every colour once", () => {
    const all = hangAll(five);
    expect(all).toHaveLength(25);
    expect(new Set(all.map((hung) => hung.key)).size).toBe(25);
  });
  it("starts with the first piece in its lead colour", () => {
    const lead = leadColour(five[0]!)!;
    expect(hangAll(five)[0]!.product.id).toBe("p1");
    expect(hangAll(five)[0]!.colour).toBe(lead);
  });
  it("never hangs one print or one colour twice in a row", () => {
    const all = hangAll(five);
    all.forEach((hung, i) => {
      const next = all[(i + 1) % all.length]!;
      expect(next.product.id).not.toBe(hung.product.id);
      expect(next.colour).not.toBe(hung.colour);
    });
  });
  it("leaves out what has no cut-out picture", () => {
    expect(hangAll([piece(9), piece(1, ["Black", "Lime"])])).toHaveLength(1);
    expect(hangAll([])).toEqual([]);
  });
});

describe.each([
  ["wide", WIDE],
  ["phone", PHONE],
])("where they hang, %s", (_, scene) => {
  it("runs along the rail without jumping", () => {
    let last = placeAt(-9, scene);
    for (let o = -9; o < 15; o += 0.02) {
      const now = placeAt(o, scene);
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.05);
      expect(Math.abs(now.yaw - last.yaw)).toBeLessThan(0.08);
      last = now;
    }
  });
  it("turns the chosen one to face you, in front of the row", () => {
    expect(Math.abs(placeAt(0, scene).yaw)).toBeLessThan(0.1);
    expect(placeAt(0, scene).z).toBeGreaterThan(placeAt(-1, scene).z);
  });
  it("stays on this side of the wall", () => {
    expect(placeAt(15.5, scene).z).toBeGreaterThan(-3.5);
  });
});

describe("moving the rail", () => {
  it("goes to the one asked for and stops there", () => {
    const rail = createRail(25);
    rail.goTo(3);
    expect(rail.front()).toBe(3);
    expect(settle(rail)).toBeLessThan(400);
    expect(rail.offset(3)).toBeCloseTo(0, 5);
    expect(rail.step(1 / 60)).toBe(false);
  });
  it("takes the short way round", () => {
    const rail = createRail(25);
    rail.goTo(23);
    rail.step(1 / 60);
    expect(rail.position()).toBeGreaterThan(20);
    settle(rail);
    expect(rail.offset(23)).toBeCloseTo(0, 5);
  });
  it("ends on the last one tapped", () => {
    const rail = createRail(25);
    for (const i of [4, 9, 2]) {
      rail.goTo(i);
      for (let k = 0; k < 6; k += 1) rail.step(1 / 60);
    }
    settle(rail);
    expect(rail.offset(2)).toBeCloseTo(0, 5);
  });
  it("carries on after a flick, and settles on a whole hoodie", () => {
    const rail = createRail(25);
    rail.grab();
    rail.drag(0.4);
    rail.release(9);
    settle(rail);
    const at = rail.front();
    expect(at).toBeGreaterThan(0);
    expect(rail.offset(at)).toBeCloseTo(0, 5);
  });
  it("holds a single hoodie still", () => {
    const rail = createRail(1);
    rail.next(1);
    settle(rail);
    expect(rail.front()).toBe(0);
    expect(rail.offset(0)).toBeCloseTo(0, 5);
  });
  it("closes the gap when one is taken, and the next comes to the front", () => {
    const rail = createRail(25);
    rail.goTo(24);
    settle(rail);
    rail.take(24);
    settle(rail);
    expect(rail.taken(24)).toBe(true);
    expect(rail.front()).toBe(0);
    expect(rail.offset(0)).toBeCloseTo(0, 5);
    rail.goTo(24);
    settle(rail);
    expect(rail.taken(24)).toBe(false);
    expect(rail.offset(24)).toBeCloseTo(0, 5);
  });
  it("keeps you where you are when an earlier one leaves", () => {
    const rail = createRail(25);
    rail.goTo(5);
    settle(rail);
    rail.take(2);
    settle(rail);
    expect(rail.front()).toBe(5);
    expect(rail.offset(5)).toBeCloseTo(0, 5);
  });
  it("skips what was taken when stepping along", () => {
    const rail = createRail(25);
    rail.take(1);
    settle(rail);
    rail.next(1);
    settle(rail);
    expect(rail.front()).toBe(2);
  });
  it("jumps instead of sliding when asked to keep still", () => {
    const rail = createRail(25);
    rail.still = true;
    rail.goTo(7);
    rail.step(1 / 60);
    expect(rail.offset(7)).toBeCloseTo(0, 5);
    expect(rail.step(1 / 60)).toBe(false);
  });
  it("has arrived before its cloth stops swaying, and not before", () => {
    const rail = createRail(25);
    expect(rail.arrived()).toBe(true);
    rail.goTo(3);
    rail.step(1 / 60);
    expect(rail.arrived()).toBe(false);
    let seconds = 0;
    while (!rail.arrived() && seconds < 10) {
      rail.step(1 / 60);
      seconds += 1 / 60;
    }
    expect(seconds).toBeLessThan(1.6);
    rail.grab();
    expect(rail.arrived()).toBe(false);
  });
});
