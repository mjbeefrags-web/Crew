import { describe, expect, it } from "vitest";
import cut from "./scenes.json";
import {
  FALL,
  holeRadius,
  JOURNEY,
  opening,
  presence,
  project,
  sceneFor,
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

  it("shows the whole print first, and nothing once it is passed", () => {
    expect(opening(0)).toBe(0);
    expect(opening(1)).toBeGreaterThan(1);
    expect(presence(1, 0)).toBe(1);
    expect(presence(1, 0.95)).toBe(0);
  });

  it("knows which pieces have a world", () => {
    expect(worldOf("mind-03-psychedelic-hoodie")).toBe("mind-03");
    expect(worldOf("something-else")).toBeNull();
  });
});
