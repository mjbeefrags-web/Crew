/**
 * What Home's black hole eats: objects cut from the five prints, one print
 * after another. Each one is on the sky behind the hole and circles in; the
 * hole's own gravity does the rest (webgl.ts): it is drawn out along its path,
 * shows up a second time on the far side, closes into a ring as it passes
 * straight behind, and is gone. The colour it leaves runs once round the disk.
 */
import book from "../data/hole.json";
import { B_CRIT, followToSky } from "./bend";
import type { Rgb } from "./webgl";

export type Meal = {
  /** Its place in the row of objects (public/images/hole/things.webp). */
  cell: number;
  /** On the sky's plane, in M from straight behind the hole; y is up. */
  x: number;
  y: number;
  /** How big, in M. */
  size: number;
  /** Radians. */
  turn: number;
  alpha: number;
};

export const rgb = (value: string): Rgb => {
  const n = Number.parseInt(value.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
/** As the shader compares colours: gamma undone, length one. */
export const direction = (value: string): Rgb => {
  const [r, g, b] = rgb(value).map((c) => c ** 2.2) as [number, number, number];
  const long = Math.hypot(r, g, b);
  return [r / long, g / long, b / long];
};
/** The same, as bright as it can be. */
const pure = (value: string): Rgb => {
  const own = rgb(value).map((c) => c ** 2.2) as [number, number, number];
  const most = Math.max(...own);
  return [own[0] / most, own[1] / most, own[2] / most];
};

/** Seconds from the edge of sight to gone; thrown in by hand, quicker. */
const TRIP = 8.5;
const THROWN = 3.2;
/** Between one setting off and the next. */
const EVERY = { 1: 10, 2: 6 } as const;
/** It comes in from the right, and the nearer it is the faster it whips round:
 *  over the top and down the far side, clear of the words on the left and of
 *  the cards under the hole. */
const FROM = 0.2;
const SWEEP = 3.3;
/** How wide of the hole it is first seen, in M, and where the sky straight
 *  behind the hole is seen: the Einstein ring. */
const WIDE = 31;

/** Where to put something on the sky so that it is seen this far out. */
const RING = (() => {
  let [low, high] = [B_CRIT * 1.8, B_CRIT * 3.2];
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (followToSky(middle).x < 0) low = middle;
    else high = middle;
  }
  return high;
})();

type Going = {
  cell: number;
  born: number;
  trip: number;
  from: number;
  wide: number;
};

export function createFeast({ most }: { most: 1 | 2 }) {
  let going: Going[] = [];
  let next = 2.5;
  let count = 0;
  let last = 0;
  let finished: Rgb | null = null;

  const send = (time: number, trip: number, from: number, wide: number) => {
    going.push({
      cell: count % book.meals.length,
      born: time,
      trip,
      from,
      wide,
    });
    count += 1;
    next = time + EVERY[most];
  };

  return {
    /** Everything on its way in at `time`, in seconds; it only runs forward. */
    at(time: number): Meal[] {
      // Away for a while (another tab): what was falling is long gone, and
      // nothing has queued up.
      if (time - last > 5) {
        going = [];
        next = Math.max(next, time + 1);
      }
      last = time;
      if (time >= next && going.length < most) send(time, TRIP, FROM, WIDE);
      const meals: Meal[] = [];
      going = going.filter((one) => {
        const s = (time - one.born) / one.trip;
        if (s >= 1) {
          finished = pure(book.meals[one.cell]!.colour);
          return false;
        }
        // Slow at first, then faster and faster, as falling is.
        const fall = s ** 1.6;
        const seen = one.wide + (RING - one.wide) * fall;
        const out = Math.max(followToSky(seen).x, 0);
        const round = one.from + SWEEP * fall ** 2.4;
        meals.push({
          cell: one.cell,
          x: out * Math.cos(round),
          y: out * Math.sin(round),
          size: 6.6 - 1.2 * fall,
          turn: Math.sin(one.born) * 0.25 + round * 0.55 * fall,
          alpha: Math.min(1, s * 6) * Math.min(1, (1 - s) * 14),
        });
        return true;
      });
      return meals;
    },
    /** Someone touched the hole: throw one in from there (radians, up is +). */
    throwIn(time: number, from: number) {
      if (going.length >= 2) return;
      send(time, THROWN, from, 22);
    },
    /** The colour of one just swallowed, once. */
    swallowed(): Rgb | null {
      const colour = finished;
      finished = null;
      return colour;
    },
  };
}
