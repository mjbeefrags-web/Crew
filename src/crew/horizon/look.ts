/**
 * How each stop of the flight looks: the disk in the print's colour and the
 * sky lettering tinted to match. Shared by the flight (Voyage.tsx), its
 * still pictures (lighter tiers) and the "Save your horizon" poster, so all
 * three show the same thing.
 */
import { coloursFor } from "./Horizon";
import { WORD_ROWS } from "./skyWords";
import {
  cameraAt,
  drawVoyage,
  HOLDS,
  type Vec3,
  type VoyageGl,
} from "./voyageGl";

export const hex = (value: string): Vec3 => {
  const n = Number.parseInt(value.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const STARLIGHT: Vec3 = [1, 0.96, 0.9];

export type StopLook = { hot: Vec3; warm: Vec3; word: Vec3 };

/** One look per stop: the five prints' tints, then (up to `total`) the
 *  horizon in the hole's own gold with starlight lettering. */
export function stopLooks(tints: readonly string[], total: number): StopLook[] {
  const base = coloursFor();
  const looks: StopLook[] = tints.map((tint) => {
    const own = coloursFor(tint);
    return {
      hot: mix3(base.hot, own.hot, 0.8),
      warm: mix3(base.warm, own.warm, 0.8),
      word: mix3(hex(tint), STARLIGHT, 0.35),
    };
  });
  while (looks.length < total)
    looks.push({ hot: base.hot, warm: base.warm, word: STARLIGHT });
  return looks;
}

/** Where along the flight each stop is seen best: the middle of its hold. */
export const STOP_VIEW = HOLDS.map(([from, to]) => (from + to) / 2);

/** Draw stop `index` held still, as the flight shows it mid-hold. The
 *  caller has sized the canvas and uploaded the sky words. */
export function drawStop(
  gl: VoyageGl,
  look: StopLook,
  index: number,
  size: { width: number; height: number; centreY: number; zoom?: number },
) {
  const progress = STOP_VIEW[index] ?? 0;
  drawVoyage(gl, {
    width: size.width,
    height: size.height,
    unit: 0.5 * Math.min(size.height, size.width * 1.35) * (size.zoom ?? 1),
    // Stars sized for how large the picture is shown, not for its pixels.
    pixel: Math.max(1, Math.min(size.width, size.height) / 640),
    centreY: size.centreY,
    stepScale: 0.6,
    camera: cameraAt(progress),
    time: 12,
    fade: 0,
    hot: look.hot,
    warm: look.warm,
    words: {
      a: index,
      b: index,
      mix: 0,
      alpha: 1,
      tint: look.word,
      rows: WORD_ROWS,
    },
  });
}
