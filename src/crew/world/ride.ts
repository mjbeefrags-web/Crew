import { TEMPO, type Law } from "./laws";
import { ENTER, JOURNEY } from "./scene";

/**
 * "Carry me": an autopilot through a print's world, moving the way that world
 * itself moves (laws.ts), so the camera and the picture keep one time:
 *
 *  - The Hourglass: you are on its clock. Time stops and so do you; it runs
 *    back and takes you back a little; then on.
 *  - The Loop Corridor: a slow glide, swaying, being watched; an eye closes
 *    each time you look at it.
 *  - The Becoming Room: every change of channel throws you forward.
 *  - The Signal Sea: a push on every beat.
 *  - The Open Tabs: a step, a stop, and another tab opens; a step.
 *
 * Pure numbers from the world's own clock, so carrying on from any point is
 * the same as never having stopped.
 */
export type Ride = {
  /** How fast you are moving in, in print units a second (back is negative). */
  speed: number;
  /** Which touch it is up to: it touches something each time this goes up. */
  touches: number;
  /** 1 while time is held (the hourglass only). */
  stop: number;
  /** The world's own pace on the ride: 1 as usual, negative runs back. */
  rate: number;
};

/** Cruising speed: a whole world in about five seconds. */
export const CRUISE = (JOURNEY - ENTER) / 4;
/** Seconds it waits at the hole, asking whether to stop, before it goes on. */
export const DWELL = 1;
/** Seconds of the hourglass's turn on the ride: on, held, back, on. */
const TURN = 5;
/** Seconds between channels, and between tabs. */
export const CHANNEL = 1.1;
export const TAB = 0.8;

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const between = (t: number, from: number, to: number, soft: number) =>
  smooth((t - from) / soft) - smooth((t - to) / soft);

/**
 * `t` is seconds carried in this world, `clock` the world's own time (what its
 * beat is counted in).
 */
export function ride(law: Law, t: number, clock: number): Ride {
  switch (law) {
    case "time": {
      const at = t % TURN;
      const held = between(at, 2, 2.6, 0.22);
      const back = between(at, 2.75, 3.35, 0.22);
      const rate = (1 - held) * (1 - 2.1 * back);
      return {
        speed: CRUISE * 1.45 * (rate < 0 ? rate * 0.55 : rate),
        touches: Math.floor(t / 1.4) + 1,
        stop: held,
        rate,
      };
    }
    case "channels": {
      const at = t % CHANNEL;
      return {
        speed: CRUISE * (0.5 + 2.76 * Math.exp(-5 * at)),
        touches: Math.floor(t / CHANNEL) + 1,
        stop: 0,
        rate: 1,
      };
    }
    case "beat": {
      const beats = clock * TEMPO;
      const at = beats - Math.floor(beats);
      return {
        speed: CRUISE * (0.35 + 3.27 * Math.exp(-5 * at)),
        // Every other beat, so each note is heard.
        touches: Math.floor(beats / 2),
        stop: 0,
        rate: 1,
      };
    }
    case "tabs": {
      const at = (t % TAB) / TAB;
      const step = at < 0.6 ? Math.sin((at / 0.6) * Math.PI) ** 2 : 0;
      return {
        speed: CRUISE * step * 3.33,
        touches: Math.floor(t / TAB + 0.4),
        stop: 0,
        rate: 1,
      };
    }
    default:
      return {
        speed: CRUISE * (1 + 0.4 * Math.sin(t * 1.9)),
        touches: Math.floor(t / 1.2) + 1,
        stop: 0,
        rate: 1,
      };
  }
}

/** Slows as the hole comes up, so it arrives instead of hitting it. */
export const easeIn = (travel: number) =>
  Math.min(1, Math.max(0.08, (JOURNEY - travel) / 1.1));

/** Where the ride looks: wide slow curves, wider in the corridor. */
export function gaze(law: Law, t: number): { x: number; y: number } {
  const wide = law === "eyes" ? 0.15 : 0.085;
  return {
    x: wide * Math.sin(t * 0.52),
    y: wide * 0.55 * Math.sin(t * 0.37 + 0.8),
  };
}
