import { worldOf } from "../world/laws";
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

/** One from each of these pieces' prints, then a second from each, and so on,
 *  so every piece is there before any is there twice. */
export function thingsOf(slugs: readonly string[], most = 8): string[] {
  const sets = [...new Set(slugs)].flatMap((slug) => {
    const id = worldOf(slug);
    return id ? [THINGS[id]] : [];
  });
  const all: string[] = [];
  for (let turn = 0; turn < 4; turn += 1)
    for (const set of sets) if (set[turn]) all.push(set[turn]!);
  return all.slice(0, most);
}
