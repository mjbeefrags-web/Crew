import type { WorldId } from "./scene";

/**
 * Each world keeps its own law, taken from what its print says:
 *
 *  - The Hourglass, "Time doesn't exist here": time runs, stops and runs
 *    back, and holding your finger down stops it.
 *  - The Loop Corridor, "Life in scroll": every eye watches you and blinks.
 *  - The Becoming Room, "Unfinished evolution": the sets change channel, by
 *    themselves and when you touch one.
 *  - The Signal Sea, "Lost in the frequency": one beat runs through all of
 *    it, out from the hole, and everything you touch is a note.
 *  - The Open Tabs, "Too many tabs": things pop open as you near them, and
 *    touching empty space opens another.
 *
 * Pure numbers, so they can be tested; artWorld.ts draws them.
 */
export type Law = "time" | "eyes" | "channels" | "beat" | "tabs";

export const LAWS: Record<WorldId, Law> = {
  "mind-01": "time",
  "mind-02": "eyes",
  "mind-03": "channels",
  "mind-04": "beat",
  "mind-05": "tabs",
};

/** The world a piece opens into, from its address. */
export const worldOf = (slug: string): WorldId | null => {
  const id = slug.slice(0, 7);
  return id in LAWS ? (id as WorldId) : null;
};

/** What to try, in the bar under the world once you are inside it. */
export const HINTS: Record<Law, string> = {
  time: "Press and hold to stop time",
  eyes: "Tap an eye to make it blink",
  channels: "Tap a TV to change the channel",
  beat: "Tap anything to play it",
  tabs: "Tap anywhere to open another tab",
};

/** What the world's dust is made of. The numbers are the shader's. */
export const DUST: Record<Law, number> = {
  time: 0, // sand
  eyes: 1, // hearts, as on its photos
  channels: 2, // pixels
  beat: 3, // rings of sound
  tabs: 4, // stars
};

const TURN = 26;
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * How fast the hourglass's time runs, `now` seconds in: on for a while, to a
 * stop, back for a shorter while, and on again. Everywhere else, time is time.
 */
export function pace(law: Law, now: number): number {
  if (law !== "time") return 1;
  const t = ((now % TURN) + TURN) % TURN;
  // Forward for 13 s, turning over 3 s, back for 7 s, turning over 3 s.
  const back = smooth((t - 13) / 3) - smooth((t - 23) / 3);
  return 1 - 2.4 * back;
}

/** Beats per second in the Signal Sea; its sound keeps the same time. */
export const TEMPO = 1.6;
/** 1 on the beat, falling away before the next. `late` is in beats: the wave
 *  comes from the hole, so nearer things move later. */
export function beat(law: Law, now: number, late = 0): number {
  if (law !== "beat") return 0;
  const t = now * TEMPO - late;
  return Math.exp(-5 * (t - Math.floor(t)));
}

/** A tap's spring: a push that rings out and is gone in about a second. */
export const spring = (age: number) =>
  age < 0 || age > 1.6 ? 0 : Math.exp(-4.2 * age) * Math.sin(15 * age);

/** How open a thing is, `ahead` of you, where things pop open as you come:
 *  shut, then a little past open, then open. */
export function pop(ahead: number, from: number): number {
  const t = Math.min(1, Math.max(0, (from - ahead) / 0.9));
  if (t <= 0) return 0;
  const c = 2.2;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}

/** How far shut an eye is, 0 to 1: a quick blink every few seconds, each eye
 *  at its own moment. */
export function blink(now: number, phase: number): number {
  const every = 4.2 + (phase % 1.9);
  const t = (((now + phase * 3.1) % every) + every) % every;
  return t < 0.22 ? Math.sin((t / 0.22) * Math.PI) : 0;
}

/** Where each drawn eye looks, from its middle (-1 to 1, y up), measured off
 *  the print; the shader moves its iris from there towards you. */
export const GAZE: Record<string, readonly [number, number]> = {
  "eye-a": [0.28, -0.04],
  "eye-b": [0.38, 0.14],
  "eye-c": [-0.34, 0.1],
  "eye-d": [-0.31, -0.14],
  "eye-e": [-0.23, -0.1],
  "eye-f": [-0.26, -0.03],
  "eye-g": [0.14, 0.09],
  "eye-h": [-0.27, 0.13],
  "eye-i": [-0.02, 0.15],
  "eye-j": [0.2, 0.17],
  "eye-k": [-0.06, 0.18],
  "eye-l": [-0.18, 0.07],
};

/** The sets that can stand in for one another: near enough the same shape. */
export const CHANNELS = [
  "tv-headphones",
  "tv-skate",
  "tv-painter",
  "tv-game",
  "tv-chef",
  "tv-bars",
  "tv-ball",
] as const;
/** Seconds between a set's own changes of channel. */
export const CHANNEL_EVERY = 5.5;
