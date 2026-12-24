import type { WorldId } from "../world/scene";

/**
 * Single objects cut out of the five prints (public/images/things), at their
 * drawn size or 360 px, whichever is smaller. They are the garments' own
 * artwork, nothing else.
 */
export const thing = (name: string) => `/images/things/${name}.webp`;

/** Whose is whose, so a piece is only ever dressed in its own print. */
export const THINGS: Record<WorldId, readonly string[]> = {
  "mind-01": ["clock", "dreamer", "clock-melt", "books"],
  "mind-02": ["eye", "paris", "eye-left"],
  "mind-03": ["tv-bars", "bubble", "tv-camera"],
  "mind-04": ["cassette", "disco", "cd", "vinyl"],
  "mind-05": ["keyhole", "loading", "round-door", "porthole"],
};
