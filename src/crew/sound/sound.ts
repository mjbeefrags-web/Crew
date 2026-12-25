import { create } from "zustand";
import type { Hearing, HoleVoice } from "./holeVoice";

/**
 * One switch and one mixing desk for every sound on the site. Off on every
 * visit: a shop never starts making noise by itself, and the choice is not
 * remembered. Turning it on is a press, so the browser allows audio; the
 * voice itself (holeVoice.ts) is only fetched then.
 *
 * There is one black hole, so there is one voice. Whatever has the hole on
 * screen says how near it is (`hear`); the nearest is what you hear, and it
 * carries on unbroken from the home page into the flight, a fall, a world.
 */
export type Desk = { context: AudioContext; out: GainNode };

let desk: Desk | null = null;
let voice: HoleVoice | null = null;
let asked = false;
let sleeping = 0;
let falling = 0;
/** What is making sound, or could at any moment. */
const near = new Map<string, Hearing>();

function open(): Desk | null {
  if (desk) return desk;
  const Context =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext);
  if (!Context) return null;
  const context = new Context();
  const out = context.createGain();
  out.gain.value = 0;
  // Several things can sound at once: held under the ceiling, never clipped.
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -9;
  limit.knee.value = 6;
  limit.ratio.value = 14;
  limit.attack.value = 0.004;
  limit.release.value = 0.22;
  out.connect(limit);
  limit.connect(context.destination);
  desk = { context, out };
  document.addEventListener("visibilitychange", settle);
  return desk;
}

/** Runs the desk while something sounds, and rests it otherwise. */
function settle() {
  if (!desk) return;
  const { context, out } = desk;
  const run = useSound.getState().on && !document.hidden && near.size > 0;
  window.clearTimeout(sleeping);
  if (run) {
    if (context.state === "suspended") void context.resume();
    out.gain.setTargetAtTime(1, context.currentTime, 0.25);
    return;
  }
  out.gain.setTargetAtTime(0, context.currentTime, 0.1);
  // Let it die away first; a hidden tab goes quiet at once.
  sleeping = window.setTimeout(
    () => void context.suspend(),
    document.hidden ? 0 : 1600,
  );
}

type Sound = { on: boolean; toggle: () => void };

export const useSound = create<Sound>((set, get) => ({
  on: false,
  toggle: () => {
    if (get().on) {
      set({ on: false });
      settle();
      return;
    }
    const made = open();
    if (!made) return;
    // Inside the press itself: Safari allows it nowhere else.
    void made.context.resume();
    set({ on: true });
    settle();
    if (asked) return;
    asked = true;
    void import("./holeVoice").then(
      ({ createHoleVoice }) => {
        voice = createHoleVoice(made.context, made.out);
        voice.hear(nearest());
      },
      () => {
        asked = false;
      },
    );
  },
}));

/** The desk, for sounds of a scene's own; null while sound is off. */
export const soundDesk = (): Desk | null =>
  useSound.getState().on ? desk : null;

function nearest(): Hearing {
  let best: Hearing = { near: 0, tension: 0, inside: 0 };
  for (const it of near.values()) if (it.near >= best.near) best = it;
  return best;
}

/** How near the hole is from here (every frame is fine); null when it has
 *  gone. `key` is whoever is asking. */
export function hear(key: string, how: Hearing | null) {
  const before = near.size;
  if (how) near.set(key, how);
  else if (!near.delete(key)) return;
  if (!desk) return;
  if (before !== near.size) settle();
  if (useSound.getState().on) voice?.hear(nearest());
}

const speak = (say: (voice: HoleVoice) => void) => {
  if (useSound.getState().on && voice && !document.hidden) say(voice);
};
/** A note as a piece breaks out of the hole. */
export const bell = (index: number, side = 0) =>
  speak((it) => it.bell(index, side));

/** Something falls in, taking this many seconds. Also where nothing else is
 *  sounding, such as a page change: the desk wakes for it and rests again. */
export function fall(seconds: number, deep = false) {
  if (!useSound.getState().on) return;
  hear("fall", { near: 0, tension: 0, inside: 0 });
  speak((it) => it.fall(seconds, deep));
  window.clearTimeout(falling);
  falling = window.setTimeout(
    () => hear("fall", null),
    seconds * 1000 + (deep ? 3200 : 1500),
  );
}
