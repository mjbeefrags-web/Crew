import { describe, expect, it } from "vitest";
import { cameraAt, FLIGHT, HOLDS, type Vec3 } from "./voyageGl";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const SAMPLES = 4000;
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
      expect(dot(a.forward, b.forward)).toBeGreaterThan(Math.cos(0.02));
      expect(dot(a.up, b.up)).toBeGreaterThan(Math.cos(0.02));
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
      expect(Math.abs(roll)).toBeLessThan(0.002);
      total += roll;
    }
    // Not even slowly, over the whole flight (well under a degree).
    expect(Math.abs(total)).toBeLessThan(0.3);
  });

  it("orbits the hole when steered: it stays centred, the camera moves", () => {
    const base = cameraAt(0.3);
    const turned = cameraAt(0.3, { yaw: 40, pitch: 20 });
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

  it("opens by dashing round the hole, not by zooming out and in", () => {
    const dashes = FLIGHT.filter((stop) => stop.move === "dash");
    expect(dashes).toHaveLength(2);
    for (const dash of dashes) {
      const before = FLIGHT[FLIGHT.indexOf(dash) - 1]!;
      let last = cameraAt(before.at);
      let travelled = 0;
      for (let i = 1; i <= 200; i++) {
        const now = cameraAt(before.at + ((dash.at - before.at) * i) / 200);
        // Never pulls back, never loses sight of the hole.
        expect(now.distance).toBeLessThanOrEqual(last.distance + 1e-9);
        expect(Math.hypot(...now.hole)).toBeLessThan(1e-6);
        travelled += Math.acos(
          Math.min(
            1,
            dot(now.position, last.position) / (now.distance * last.distance),
          ),
        );
        last = now;
      }
      expect(travelled).toBeGreaterThan((110 * Math.PI) / 180);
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
