/**
 * How sharp a live scene (the black holes, the shop sky, the worlds) is
 * drawn, adjusted to what the machine can do right now. Only the render
 * buffer's resolution changes; the picture and its motion stay the same.
 *
 * - Down: frames have been late for a sustained stretch (by time, not a
 *   frame count), one notch at a time, then a pause before judging again,
 *   so one busy moment can't cascade all the way to the floor.
 * - Not the machine's fault: if fewer pixels didn't make frames any faster,
 *   the graphics chip was never the limit. The screen has its own pace
 *   (iPhone Low Power Mode and Chrome's Energy Saver draw every page at 30 a
 *   second), so go back to sharp and expect that pace from then on.
 * - Up: once frames have been on time for a while, one notch back, never
 *   above the ceiling. A laptop that was busy for a few seconds (a video
 *   call, an update, a heavy page change) gets its full black hole back
 *   without a refresh.
 * - Give up: only after sustained, really low frame rates at the lowest
 *   resolution. The black holes then draw less (Horizon.tsx, Voyage.tsx) and
 *   stay live; they never turn into a picture. The shop's sky stops.
 *
 * One gap of 150 ms or more is a pause (hidden tab, off screen), not
 * slowness; nothing but such gaps is a machine that can't draw this at all.
 */
const LATE = 1.35;
const ON_TIME = 1.22;
const DOWN_AFTER_MS = 1_500;
const UP_AFTER_MS = 8_000;
const GIVE_UP_AFTER_MS = 4_000;
const SETTLE_MS = 2_000;
const PAUSE_MS = 150;
const STEP = 0.75;
/** Slower than this (about 24 a second) is not worth its sharpness. */
const HOPELESS_MS = 42;
/** Frames must get at least this much faster for fewer pixels to be worth it. */
const HELPED = 0.88;

export type ResolutionDecision = "down" | "up" | "give-up" | null;

/** The frame interval this screen turned out to have, 0 until one is learned.
 *  Shared: the next scene doesn't have to go soft to find out again. */
let displayPace = 0;

/** Test-only reset. */
export function forgetDisplayPace(): void {
  displayPace = 0;
}

export function createResolutionControl({
  start,
  floor,
  ceiling = start,
  step = STEP,
  downAfterMs = DOWN_AFTER_MS,
  upAfterMs = UP_AFTER_MS,
  settleMs = SETTLE_MS,
}: {
  start: number;
  floor: number;
  /** The sharpest it may get; where it starts, unless it starts low. */
  ceiling?: number;
  step?: number;
  downAfterMs?: number;
  upAfterMs?: number;
  settleMs?: number;
}) {
  let scale = start;
  let lateMs = 0;
  let slowFor = 0;
  let calmFor = 0;
  let settle = 0;
  let crawl = 0;
  // Where this run of steps down began, and how long frames took there.
  let from: { scale: number; ms: number } | null = null;

  const changed = () => {
    slowFor = 0;
    calmFor = 0;
    settle = settleMs;
  };

  return {
    get scale() {
      return scale;
    },
    /** One notch sharper without waiting: for a scene at rest, where nothing
     *  measures the GPU. If it was too much, the next frames say so. */
    raise(): boolean {
      if (scale >= ceiling) return false;
      scale = Math.min(ceiling, scale / step);
      from = null;
      changed();
      return true;
    },
    /** One frame interval, and the interval the budget asks for. */
    observe(gapMs: number, targetMs: number): ResolutionDecision {
      if (!(gapMs > 0)) return null;
      if (gapMs >= PAUSE_MS) {
        slowFor = 0;
        calmFor = 0;
        crawl += Math.min(gapMs, 500);
        if (crawl < GIVE_UP_AFTER_MS) return null;
        crawl = 0;
        changed();
        return "give-up";
      }
      crawl = Math.max(0, crawl - gapMs * 2);
      const expected = Math.max(targetMs, displayPace);
      // One long frame says little: it may not weigh more than three.
      const sample = Math.min(gapMs, Math.max(expected * 3, HOPELESS_MS * 2));
      lateMs = lateMs ? lateMs * 0.85 + sample * 0.15 : sample;
      if (settle > 0) {
        settle -= gapMs;
        return null;
      }
      if (lateMs > expected * LATE) {
        slowFor += gapMs;
        calmFor = 0;
      } else if (lateMs < expected * ON_TIME) {
        calmFor += gapMs;
        slowFor = 0;
      }
      // The cap is gone (plugged in again): expect full speed again.
      if (displayPace && lateMs < displayPace * 0.75) displayPace = 0;

      const atFloor = scale <= floor + 1e-3;
      if (atFloor && slowFor >= downAfterMs && lateMs < HOPELESS_MS) {
        if (from && lateMs > from.ms * HELPED) {
          displayPace = lateMs;
          scale = from.scale;
          from = null;
          changed();
          return "up";
        }
      }
      if (atFloor && slowFor >= GIVE_UP_AFTER_MS && lateMs >= HOPELESS_MS) {
        changed();
        return "give-up";
      }
      if (!atFloor && slowFor >= downAfterMs) {
        from ??= { scale, ms: lateMs };
        scale = Math.max(floor, scale * step);
        changed();
        return "down";
      }
      if (scale < ceiling && calmFor >= upAfterMs) {
        scale = Math.min(ceiling, scale / step);
        from = null;
        changed();
        return "up";
      }
      return null;
    },
  };
}
