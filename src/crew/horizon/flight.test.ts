import { describe, expect, it } from "vitest";
import { cameraAt, FLIGHT, HOLDS, type Vec3 } from "./voyageGl";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const SAMPLES = 4000;
/** The bottom of the dive through the dark, where the eyes turn from the hole
 *  to look along the way the camera skims (voyageGl.ts DIVE_LOOK): the view
 *  may turn faster there, and "roll about the line to the hole" means
 *  nothing while the hole is behind the shoulder. */
const dive = (() => {
  const i = FLIGHT.findIndex((stop) => stop.move === "through");
  return [FLIGHT[i - 1]!.at, FLIGHT[i]!.at] as const;
})();
const inDive = (p: number) => p > dive[0] && p < dive[1];
const frames = Array.from({ length: SAMPLES + 1 }, (_, i) =>
  cameraAt(i / SAMPLES),
);

describe("the flight", () => {
  it("keeps a square, unit camera frame everywhere, over the poles too", () => {
    for (const f of frames) {
      expect(dot(f.forward, f.forward)).toBeCloseTo(1, 6);
      expect(dot(f.up, f.up)).toBeCloseTo(1, 6);
      expect(dot(f.right, f.right)).toBeCloseTo(1, 6);
      expect(Math.abs(dot(f.forward, f.up))).toBeLessThan(1e-6);
      expect(Math.abs(dot(f.forward, f.right))).toBeLessThan(1e-6);
    }
  });

  it("never jumps: the view turns smoothly from one moment to the next", () => {
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      const most = inDive(i / SAMPLES) ? 0.035 : 0.02;
      expect(dot(a.forward, b.forward)).toBeGreaterThan(Math.cos(most));
      expect(dot(a.up, b.up)).toBeGreaterThan(Math.cos(most));
    }
  });

  it("never rolls by itself: the POV moves, the picture doesn't spin", () => {
    let total = 0;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      // Turn of the up direction about the line to the hole, this step
      // (measured square to that line, so turning the head aside to look
      // past the shadow doesn't count).
      const toHole: Vec3 = [-a.position[0], -a.position[1], -a.position[2]];
      const side = cross(toHole, a.up);
      const n = Math.hypot(...side);
      const roll = Math.atan2(dot(b.up, side) / n, dot(b.up, a.up));
      if (inDive(i / SAMPLES)) continue;
      expect(Math.abs(roll)).toBeLessThan(0.002);
      total += roll;
    }
    // Not even slowly, over the whole flight (well under a degree).
    expect(Math.abs(total)).toBeLessThan(0.3);
  });

  it("orbits the hole when steered: it stays centred, the camera moves", () => {
    const base = cameraAt(0.26);
    const turned = cameraAt(0.26, { yaw: 40, pitch: 20 });
    expect(turned.distance).toBeCloseTo(base.distance, 6);
    expect(dot(turned.position, turned.position)).toBeCloseTo(
      dot(base.position, base.position),
      6,
    );
    expect(
      dot(turned.position, base.position) / dot(base.position, base.position),
    ).toBeLessThan(0.9);
    expect(turned.hole[0]).toBeCloseTo(base.hole[0], 6);
    expect(turned.hole[1]).toBeCloseTo(base.hole[1], 6);
  });

  it("holds five distinct viewpoints, one per piece", () => {
    const holds = HOLDS;
    expect(holds).toHaveLength(5);
    const seen = holds.map(([from, to]) => {
      const a = cameraAt(from!);
      const b = cameraAt(to!);
      const unit = (v: Vec3, d: number): Vec3 => [v[0] / d, v[1] / d, v[2] / d];
      // Held: under 20° of travel while the piece is out.
      expect(
        dot(unit(a.position, a.distance), unit(b.position, b.distance)),
      ).toBeGreaterThan(Math.cos((20 * Math.PI) / 180));
      return unit(a.position, a.distance);
    });
    // Each from its own side: at least 45° from every other.
    for (let i = 0; i < seen.length; i++)
      for (let j = i + 1; j < seen.length; j++)
        expect(dot(seen[i]!, seen[j]!)).toBeLessThan(Math.cos(Math.PI / 4));
  });

  it("sees the hole from above, below and edge on", () => {
    const height = frames.map((f) => f.position[2] / f.distance);
    expect(Math.max(...height)).toBeGreaterThan(0.95); // over the north pole
    expect(Math.min(...height)).toBeLessThan(-0.95); // under the south pole
    expect(height.some((h) => Math.abs(h) < 0.02)).toBe(true); // in the plane
  });

  it("dives through the dark once: down to the horizon's edge, out the far side", () => {
    const dives = FLIGHT.filter((stop) => stop.move === "through");
    expect(dives).toHaveLength(1);
    const dive = dives[0]!;
    const before = FLIGHT[FLIGHT.indexOf(dive) - 1]!;
    const middle = cameraAt((before.at + dive.at) / 2);
    expect(middle.distance).toBeLessThan(2.4);
    expect(middle.distance).toBeGreaterThan(2);
    const a = cameraAt(before.at);
    const b = cameraAt(dive.at);
    const cos = dot(a.position, b.position) / (a.distance * b.distance);
    expect(cos).toBeLessThan(-0.9); // out on the opposite side
  });

  it("starts where the hero leaves off and ends inside the photon sphere", () => {
    expect(frames[0]!.distance).toBeCloseTo(FLIGHT[0]!.distance, 6);
    expect(frames[SAMPLES]!.distance).toBeLessThan(3);
  });

  it("opens by flying past the hole: it slides aside and looms, no zoom out", () => {
    const dashes = FLIGHT.filter((stop) => stop.move === "dash");
    expect(dashes).toHaveLength(2);
    for (const dash of dashes) {
      const before = FLIGHT[FLIGHT.indexOf(dash) - 1]!;
      const from = cameraAt(before.at);
      let last = from;
      let travelled = 0;
      let aside = 0;
      for (let i = 1; i <= 200; i++) {
        const now = cameraAt(before.at + ((dash.at - before.at) * i) / 200);
        // Never further out than it set off from, never loses the hole.
        expect(now.distance).toBeLessThanOrEqual(from.distance + 1e-9);
        aside = Math.max(aside, Math.hypot(...now.hole));
        travelled += Math.acos(
          Math.min(
            1,
            dot(now.position, last.position) / (now.distance * last.distance),
          ),
        );
        last = now;
      }
      expect(travelled).toBeGreaterThan((105 * Math.PI) / 180);
      // Held dead centre, the hole would seem to turn and the camera stand
      // still: it has to cross the view, and be back in the middle to land.
      expect(aside).toBeGreaterThan(0.5);
      expect(aside).toBeLessThan(0.8);
      expect(Math.hypot(...last.hole)).toBeLessThan(0.01);
    }
  });

  it("sends the first two moves the opposite way from the last two", () => {
    /** One move as the eye sees it: the camera's travel across the screen
     *  (right, up) and how far the disk tips, in degrees. */
    const onScreen = (stop: (typeof FLIGHT)[number]) => {
      const from = FLIGHT[FLIGHT.indexOf(stop) - 1]!.at;
      const unit = (f: ReturnType<typeof cameraAt>) =>
        f.position.map((x) => x / f.distance) as unknown as Vec3;
      let last = cameraAt(from);
      let right = 0;
      let up = 0;
      let tip = 0;
      for (let i = 1; i <= 200; i++) {
        const now = cameraAt(from + ((stop.at - from) * i) / 200);
        const a = unit(last);
        const b = unit(now);
        const step: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        right += dot(step, last.right);
        up += dot(step, last.up);
        tip += Math.hypot(
          now.right[2] - last.right[2],
          now.up[2] - last.up[2],
          now.forward[2] - last.forward[2],
        );
        last = now;
      }
      return { way: [right, up, 0] as Vec3, tip: (tip * 180) / Math.PI };
    };
    const opening = FLIGHT.filter((stop) => stop.move === "dash").map(onScreen);
    const closing = FLIGHT.filter((stop) => stop.move === "hop")
      .slice(0, 2)
      .map(onScreen);
    for (const first of opening) {
      // Not a level circle, where nothing on screen would change.
      expect(first.tip).toBeGreaterThan(100);
      for (const later of closing)
        expect(dot(first.way, later.way)).toBeLessThan(0);
    }
  });

  it("hops between viewpoints: lifts away mid-move, lands closer each time", () => {
    const landings = FLIGHT.filter((stop) => stop.move === "hop");
    // (The dive between the second and third pieces is not a hop.)
    for (let i = 1; i < landings.length; i++)
      expect(landings[i]!.distance).toBeLessThan(landings[i - 1]!.distance);
    const before = FLIGHT[FLIGHT.indexOf(landings[1]!) - 1]!;
    const middle = cameraAt((before.at + landings[1]!.at) / 2);
    expect(middle.distance).toBeGreaterThan(before.distance);
  });
});
