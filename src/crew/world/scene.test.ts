import { describe, expect, it } from "vitest";
import cut from "./scenes.json";
import {
  alive,
  door,
  ENTER,
  FALL,
  farHole,
  holeRadius,
  INSIDE,
  JOURNEY,
  lift,
  presence,
  printed,
  project,
  sceneFor,
  settled,
  spread,
  WALK,
  walk,
  walkFrom,
  worldBehind,
  worldOf,
  type WorldId,
} from "./scene";

const ids = Object.keys(cut) as WorldId[];
const still = { travel: 0, leanX: 0, leanY: 0 };

describe("a print's world", () => {
  it.each(ids)("%s puts the print back together at the start", (id) => {
    const scene = sceneFor(id);
    for (const c of Object.values(cut[id].cutouts)) {
      const piece = scene.pieces.find(
        (p) => p.uv === (c.uv as readonly number[]) && p.z === c.depth,
      )!;
      const at = project(scene, still, piece.x, piece.y, piece.z);
      expect(at.x).toBeCloseTo(c.at[0], 6);
      expect(at.y).toBeCloseTo(c.at[1], 6);
      expect(piece.w * at.scale).toBeCloseTo(c.size[0], 6);
    }
  });

  it.each(ids)("%s draws far things first, all along the way", (id) => {
    const { pieces } = sceneFor(id);
    const depths = pieces.map((p) => p.z);
    expect(depths).toEqual([...depths].sort((a, b) => b - a));
    for (let travel = 0; travel < JOURNEY - 2; travel += 0.5)
      expect(
        pieces.filter((p) => presence(p.z, travel) > 0.5).length,
      ).toBeGreaterThan(5);
  });

  it("closes over the whole screen by the end of the fall", () => {
    let last = 0;
    for (let travel = 0; travel <= JOURNEY + FALL; travel += 0.1) {
      expect(holeRadius(travel)).toBeGreaterThan(last);
      last = holeRadius(travel);
    }
    // At the hole there is room round it; at the end, none on any screen.
    expect(holeRadius(JOURNEY)).toBeLessThan(0.3);
    expect(holeRadius(JOURNEY + FALL)).toBeGreaterThan(4);
    expect(Number.isFinite(holeRadius(JOURNEY + 5))).toBe(true);
  });

  it("holds the way in still, dead ahead, once inside", () => {
    const scene = sceneFor("mind-05");
    const [px, py] = scene.portal;
    for (const z of [3, 6, 12]) {
      const at = project(scene, { ...still, travel: 2 }, px * z, py * z, z);
      expect(at.x).toBeCloseTo(0, 6);
      expect(at.y).toBeCloseTo(0, 6);
    }
  });

  it("starts at the whole print, with nothing else to be seen", () => {
    expect(printed(0)).toBe(1);
    for (const hidden of [lift, door, worldBehind, alive, farHole])
      expect(hidden(0)).toBe(0);
  });

  it("stays asleep until you are at the doorway, and is all awake inside", () => {
    expect(alive(0.75)).toBe(0);
    expect(farHole(0.95)).toBe(0);
    expect(printed(ENTER)).toBe(0);
    for (const there of [lift, door, worldBehind, alive])
      expect(there(ENTER)).toBe(1);
    expect(farHole(INSIDE)).toBe(1);
    expect(spread(ENTER)).toBe(1);
  });

  it("never has you walk into an object before the print is behind you", () => {
    for (let travel = 0; travel < 1; travel += 0.02)
      expect(1 + 0.4 * spread(travel) - travel).toBeGreaterThan(0.3);
  });

  it("knows which pieces have a world", () => {
    expect(worldOf("mind-03-psychedelic-hoodie")).toBe("mind-03");
    expect(worldOf("something-else")).toBeNull();
  });
});

describe("walking into it", () => {
  it("holds still on the whole print, then never steps back", () => {
    expect(walk(0)).toBe(0);
    expect(walk(0.4)).toBe(0);
    let last = 0;
    for (let t = 0; t <= WALK + 1; t += 1 / 60) {
      expect(walk(t)).toBeGreaterThanOrEqual(last);
      // No jump: at 60 frames a second, each is a small step.
      expect(walk(t) - last).toBeLessThan(0.06);
      last = walk(t);
    }
    expect(last).toBe(INSIDE);
    expect(WALK).toBeGreaterThan(2.6);
    expect(WALK).toBeLessThan(3.6);
  });

  it("carries on from wherever you are", () => {
    for (const travel of [0.1, 0.4, 0.9, 1.4, 2.5])
      expect(walk(walkFrom(travel))).toBeCloseTo(travel, 3);
    expect(walkFrom(0)).toBe(0);
  });

  it("never leaves you stuck in the doorway", () => {
    for (let travel = 0; travel <= JOURNEY; travel += 0.05) {
      const rest = settled(travel);
      expect(rest <= 0.7 || rest >= 1.3).toBe(true);
      expect(Math.abs(rest - travel)).toBeLessThan(0.6);
    }
    expect(settled(0)).toBe(0);
    expect(settled(5)).toBe(5);
  });
});
