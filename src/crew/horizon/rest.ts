/**
 * Where the flight comes to rest. Scrolling a notch at a time, people stop
 * anywhere, and halfway between two arts there is only a half-made card or
 * empty space. So once the scrolling has stopped there, the camera goes on by
 * itself to the art it was heading for and stays. The page isn't scrolled:
 * the next notch simply carries on from there, and never jumps back.
 */
const IDLE_MS = 260;
/** This close to the start, or to the way out at the end, it stays put. */
const START = 0.012;
const OUT = 0.985;

export type Hold = readonly [number, number];
type Window = { from: number; to: number };

/** The part of each stop where there is something whole to look at: its card
 *  all the way out and its words lit. The last one is the horizon, where the
 *  words are all there is, just before the way out. */
export const restsOf = (stops: readonly Window[]): Hold[] =>
  stops.map(({ from, to }, index) =>
    index < stops.length - 1
      ? [
          from + (to - from) * 0.38,
          Math.min(from + (to - from) * 0.8, to - 0.03),
        ]
      : [to - 0.042, to - 0.03],
  );

export function createRest(holds: readonly Hold[]) {
  const first = holds[0]![0];
  const last = holds[holds.length - 1]![1];
  let raw = 0;
  let target = 0;
  let way = 1;
  let since = Number.NEGATIVE_INFINITY;
  // Where it settled, and which way it was going then.
  let held: { at: number; way: number } | null = null;

  const between = () =>
    raw > START &&
    raw < OUT &&
    !holds.some(([from, to]) => raw >= from && raw <= to);

  return {
    /** The scroll moved: where the flight should be. */
    scrolled(to: number, now: number): number {
      if (to === raw) return target;
      way = to > raw ? 1 : -1;
      raw = to;
      since = now;
      target = raw;
      if (held) {
        const ahead = way > 0 ? held.at > raw : held.at < raw;
        if (held.way === way && ahead) target = held.at;
        else held = null;
      }
      return target;
    },
    /** Every frame: the same, once it has had time to come to rest. */
    settled(now: number): number {
      if (held || now - since < IDLE_MS || !between()) return target;
      if (raw > last)
        // Past the last one there is only the way out: back to its edge.
        held = { at: last, way: -1 };
      else if (way > 0 || raw < first)
        held = { at: holds.find(([from]) => from > raw)![0], way: 1 };
      else
        held = {
          at: Math.max(...holds.map(([, to]) => (to < raw ? to : first))),
          way: -1,
        };
      target = held.at;
      return target;
    },
  };
}
