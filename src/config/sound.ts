/**
 * Click sample configuration.
 *
 * The click is a short slice of a track the owner supplies locally; it is
 * never imported from a URL and never autoplayed. `start` is the offset into
 * the file in seconds, so dropping in a fresh cut only means changing numbers
 * here (or re-running the slice step) — no component edits.
 *
 * Until `/audio/click.mp3` exists, `playSound("click")` uses the synthesised
 * "gaze" click in `src/lib/sound.ts`, so the site is never silent by accident.
 */
export const CLICK_SAMPLE = {
  /** Served from `public/audio/`. Missing file = silent fallback. */
  url: "/audio/click.mp3",
  /** Seconds into the track where the slice starts. */
  start: 0,
  /** How long the click rings, in seconds. */
  duration: 0.45,
  /** Peak gain, 0–1. Kept low: this fires on every button press. */
  gain: 0.35,
} as const;
