/**
 * How sharp the black hole is drawn, adjusted to what the machine can do
 * right now. Only the render buffer's resolution changes; the picture and
 * its motion stay exactly the same.
 *
 * - Down: frames have been late for a sustained stretch (by time, not a
 *   frame count), one notch at a time, then a pause before judging again,
 *   so one busy moment can't cascade all the way to the floor.
 * - Up: once frames have been on time for a while, one notch back, never
 *   above where it started. A laptop that was busy for a few seconds (a
 *   video call, an update, a heavy page change) gets its full black hole
 *   back without a refresh.
 * - Give up (switch to the 2D hole): only after sustained slowness at the
 *   lowest resolution, which is a machine that truly can't keep up.
 *
 * Gaps of 150 ms or more are pauses (hidden tab, off screen), not slowness.
 */
const LATE = 1.35;
const ON_TIME = 1.15;
const DOWN_AFTER_MS = 1_500;
const UP_AFTER_MS = 8_000;
const GIVE_UP_AFTER_MS = 4_000;
const SETTLE_MS = 2_000;
const PAUSE_MS = 150;
const STEP = 0.75;

export type ResolutionDecision = "down" | "up" | "give-up" | null;

export function createResolutionControl({
  start,
  floor,
}: {
  start: number;
  floor: number;
}) {
  let scale = start;
  let lateMs = 0;
  let slowFor = 0;
  let calmFor = 0;
  let settle = 0;

  const changed = () => {
    slowFor = 0;
    calmFor = 0;
    settle = SETTLE_MS;
  };

  return {
    get scale() {
      return scale;
    },
    /** One frame interval, and the interval the budget asks for. */
    observe(gapMs: number, targetMs: number): ResolutionDecision {
      if (!(gapMs > 0) || gapMs >= PAUSE_MS) {
        slowFor = 0;
        calmFor = 0;
        return null;
      }
      lateMs = lateMs ? lateMs * 0.85 + gapMs * 0.15 : gapMs;
      if (settle > 0) {
        settle -= gapMs;
        return null;
      }
      if (lateMs > targetMs * LATE) {
        slowFor += gapMs;
        calmFor = 0;
      } else if (lateMs < targetMs * ON_TIME) {
        calmFor += gapMs;
        slowFor = 0;
      }
      const atFloor = scale <= floor + 1e-3;
      if (atFloor && slowFor >= GIVE_UP_AFTER_MS) {
        changed();
        return "give-up";
      }
      if (!atFloor && slowFor >= DOWN_AFTER_MS) {
        scale = Math.max(floor, scale * STEP);
        changed();
        return "down";
      }
      if (scale < start && calmFor >= UP_AFTER_MS) {
        scale = Math.min(start, scale / STEP);
        changed();
        return "up";
      }
      return null;
    },
  };
}
