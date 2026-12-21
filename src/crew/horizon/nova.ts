/**
 * When the shop's supernovas go off and how each one ages. Nothing here
 * draws: ShopSky.tsx feeds it what is pointed at, shopSkyGl.ts paints it.
 */
export type Blast = {
  /** What it belongs to; it follows this as the page scrolls. */
  key: object;
  /** How far the shell reaches, in CSS pixels. */
  reach: number;
  colour: readonly [number, number, number];
  power: number;
  seed: number;
  /** Seconds since it went off, and since it was let go (or -1). */
  age: number;
  left: number;
};

/** Calm, whatever the pointer does: at most two flashes a second, well under
 *  the three that can trouble people sensitive to flicker. */
export const REST = 0.5;

export function createNovas(limit: number, random: () => number = Math.random) {
  const blasts: Blast[] = [];
  let since = REST;
  return {
    blasts,
    /** Set one off, unless one just did. The oldest let go makes room. */
    ignite(blast: Pick<Blast, "key" | "reach" | "colour" | "power">) {
      const same = blasts.find((item) => item.key === blast.key);
      if (same && same.left < 0) return true;
      if (since < REST) return false;
      if (blasts.length >= limit) {
        const spare = blasts.findIndex((item) => item.left >= 0);
        blasts.splice(Math.max(0, spare), 1);
      }
      since = 0;
      blasts.push({ ...blast, seed: random() * 40, age: 0, left: -1 });
      return true;
    },
    /** Nothing points at it any more: it spreads on and fades. */
    release(key: object) {
      for (const blast of blasts)
        if (blast.key === key && blast.left < 0) blast.left = 0;
    },
    step(dt: number) {
      since += dt;
      for (const blast of blasts) {
        blast.age += dt;
        if (blast.left >= 0) blast.left += dt;
      }
      for (let i = blasts.length - 1; i >= 0; i -= 1)
        if (blasts[i]!.left > FADE) blasts.splice(i, 1);
    },
  };
}

/** Seconds from letting go to gone. */
const FADE = 1.6;

/** How one looks right now: shell radius, overall strength, the first flash. */
export function phase({ age, left, reach, power }: Blast) {
  // Out fast, then coasting: never quite still while it is held.
  const spread = 1 - Math.exp(-age * 3.4) + 0.05 * Math.log1p(age);
  const gone = left < 0 ? 0 : left / FADE;
  return {
    radius: 4 + reach * spread * (1 + 0.35 * gone),
    strength:
      power *
      Math.min(1, age / 0.07) *
      (0.5 + 0.5 * Math.exp(-age * 1.5)) *
      Math.max(0, 1 - gone) ** 1.6,
    flash: Math.exp(-age * 5),
  };
}
