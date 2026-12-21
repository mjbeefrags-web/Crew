/**
 * How the stars trail while the camera flies: as on film, a star draws a
 * line as long as it moved while the shutter was open. The shutter is a
 * fixed slice of time, never "since the last frame", so a flight looks the
 * same on a 60 Hz phone and a 165 Hz monitor.
 */
import type { Camera, Vec3 } from "./voyageGl";

/** Seconds the shutter stays open. */
export const SHUTTER = 0.055;
/** A longer pause than this between frames is a cut, not a movement. */
const CUT = 0.2;

/** A view of the sky; only the flight's has a hole in it. */
export type View = Omit<Camera, "hole">;
export type Shot<V extends View = Camera> = { camera: V; at: number };

/**
 * Remember this frame's camera and return where it was when the shutter
 * opened, with the factor that stretches the movement since then to a full
 * shutter. `shots` is kept short, oldest first.
 */
export function openShutter<V extends View>(
  shots: Shot<V>[],
  camera: V,
  at: number,
) {
  const last = shots[shots.length - 1];
  if (last && (at - last.at > CUT || at < last.at)) shots.length = 0;
  shots.push({ camera, at });
  while (shots.length > 2 && at - shots[1]!.at >= SHUTTER) shots.shift();
  const first = shots[0]!;
  const age = at - first.at;
  return {
    then: first.camera,
    // Right after a cut there is little to go on: never stretch by much.
    stretch: age > 0 ? Math.min(3, SHUTTER / age) : 0,
  };
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * The camera's turn between two frames, split in two small rotations
 * (radians about the world's axes): `orbit`, carried round the hole with
 * everything in view, and `aim`, looking elsewhere from the same spot. The
 * lens turns with an orbit but not with a glance, so stars trail
 * differently under each (starTrails in voyageGl.ts).
 */
export function turnBetween(then: View, now: View, stretch = 1) {
  const orbit = cross(then.position, now.position).map(
    (value) => (value / (then.distance * now.distance)) * stretch,
  ) as [number, number, number];
  const r = cross(then.right, now.right);
  const u = cross(then.up, now.up);
  const f = cross(then.forward, now.forward);
  const aim = [0, 1, 2].map(
    (i) => ((r[i]! + u[i]! + f[i]!) / 2) * stretch - orbit[i]!,
  ) as [number, number, number];
  return { orbit, aim };
}
