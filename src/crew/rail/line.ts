import type { Product } from "../../domain/product";
import hangs from "../data/rail.json";
import { leadColour } from "../lib/lead";

/**
 * The Shop's rail as numbers: what hangs on it, where each hoodie is, and how
 * the row moves. Drawing it is railGl.ts; nothing here touches the page.
 *
 * Metres, seen from the front: x to the right, y up, z towards you. The rail
 * runs straight along z = 0 and turns away from you past x = RX.
 */
const RX = 1;
const RB = 0.95;
/** Its height. */
export const RY = 1.93;
/** The wall with the opening. */
export const WALL = -3.7;

/** Where the room was seen from (the camera of .claude/rail's pictures). */
export type Scene = {
  room: string;
  aspect: number;
  eye: readonly [number, number, number];
  /** Height of the view at one metre, and how far it looks down. */
  fov: number;
  shift: number;
  /** The opening: its middle, half its width, and where it starts to curve. */
  arch: readonly [number, number, number];
  /** Along the rail: the next one on the left, the chosen one, the next right. */
  left: number;
  front: number;
  right: number;
};
export const WIDE: Scene = {
  room: "/images/rail/room-wide.webp",
  aspect: 1.9,
  eye: [0.1, 1.5, 3.35],
  fov: 0.64,
  shift: -0.076,
  arch: [1.36, 0.8, 1.75],
  left: -1.7,
  front: -1.12,
  right: 0.12,
};
export const PHONE: Scene = {
  room: "/images/rail/room-phone.webp",
  aspect: 0.7,
  eye: [0, 1.5, 3.35],
  fov: 0.558,
  shift: -0.049,
  arch: [0.98, 0.62, 1.75],
  left: -1.67,
  front: -1.1,
  right: -0.12,
};

export type Hung = { key: string; product: Product; colour: string };

const PICTURES = hangs as unknown as Record<string, [number, number]>;
const slugOf = (colour: string) => colour.toLowerCase().replaceAll(" ", "-");
/** The name of a hoodie's cut-out picture, or "" if it has none. */
export const cutOut = (product: Product, colour: string): string => {
  const key = `${product.slug.replace(/-psychedelic-hoodie$/, "")}-${slugOf(colour)}`;
  return key in PICTURES ? key : "";
};
export const picture = (key: string, size: 512 | 1024) =>
  `/images/rail/${key}-${size}.webp`;
/** Where the top of its hanger is in the picture, as parts of it. */
export const hangerOf = (key: string) => PICTURES[key] ?? [0.5, 0.085];
/** Its place in shapes.png, column then row (scripts/cut-rail.py). */
export const shapeCell = (key: string): [number, number] => {
  const at = Object.keys(PICTURES).indexOf(key);
  return [at % 5, Math.floor(at / 5)];
};

/**
 * Every hoodie in every colour, once. A step along the rail changes both the
 * print and the colour; the first is the first piece in its lead colour.
 */
export function hangAll(products: readonly Product[]): Hung[] {
  const rows = products
    .map((product) => {
      const colours = product.colors
        .map((colour) => colour.name)
        .filter((name) => cutOut(product, name));
      return { product, colours };
    })
    .filter((row) => row.colours.length > 0);
  const lead = rows[0]
    ? Math.max(0, rows[0].colours.indexOf(leadColour(rows[0].product) ?? ""))
    : 0;
  const longest = Math.max(0, ...rows.map((row) => row.colours.length));
  const all: Hung[] = [];
  for (let round = 0; round < longest; round += 1)
    rows.forEach(({ product, colours }, at) => {
      if (round >= colours.length) return;
      const colour = colours[(lead + at + round) % colours.length]!;
      all.push({ key: cutOut(product, colour), product, colour });
    });
  return all;
}

/** A smooth curve from a to b, leaving and arriving at the given speeds. */
const curve = (a: number, b: number, da: number, db: number, t: number) => {
  const [t2, t3] = [t * t, t * t * t];
  return (
    a * (2 * t3 - 3 * t2 + 1) +
    da * (t3 - 2 * t2 + t) +
    b * (3 * t2 - 2 * t3) +
    db * (t3 - t2)
  );
};
const GAP_LEFT = 0.15;
const GAP_RIGHT = 0.2;
const PACE = 0.9;
const rad = Math.PI / 180;

export type Place = {
  x: number;
  z: number;
  yaw: number;
  /** The rail's direction there. */
  along: readonly [number, number];
  /** How far one step moves it, in metres. */
  pace: number;
};

/** How far along the rail a hoodie is, `offset` places from the chosen one. */
function along(offset: number, scene: Scene): number {
  if (offset <= -1) return scene.left + (offset + 1) * GAP_LEFT;
  if (offset < 0)
    return curve(scene.left, scene.front, GAP_LEFT, PACE, offset + 1);
  if (offset < 1)
    return curve(scene.front, scene.right, PACE, GAP_RIGHT, offset);
  return scene.right + (offset - 1) * GAP_RIGHT;
}

export function placeAt(offset: number, scene: Scene): Place {
  const s = along(offset, scene);
  const turn = Math.min(Math.max(s / RB, 0), Math.PI / 2);
  let x = RX + Math.min(s, 0);
  let z = 0;
  if (s > 0) {
    const rest = Math.max(0, s - (RB * Math.PI) / 2);
    x = RX + RB * Math.sin(turn);
    z = -RB + RB * Math.cos(turn) - rest;
  }
  // Side-on in the row; the chosen one turns to you and comes out of it.
  const near = Math.max(0, 1 - Math.abs(offset));
  const facing = near * near * (3 - 2 * near);
  const side = offset < 0 ? 66 * rad : -66 * rad + turn * 0.56;
  return {
    x,
    z: z + 0.12 * facing,
    yaw: side + (5 * rad - side) * facing,
    along: [Math.cos(turn), -Math.sin(turn)],
    pace: (along(offset + 0.05, scene) - along(offset - 0.05, scene)) * 10,
  };
}

/** How many of them hang on the left before the row starts again far right. */
const ON_THE_LEFT = 9.5;
/** Seconds for the gap to close where one was taken. */
const CLOSING = 0.45;
/** The pull towards the chosen one, and how the cloth swings after it. */
const PULL = 95;
const SWING = 2 * Math.PI * 0.95;

export type Rail = ReturnType<typeof createRail>;

/** The row's movement. `step` says whether anything still moves. */
export function createRail(count: number, start = 0) {
  // How much room each takes: 1, or on its way to 0 once taken.
  const room = new Float64Array(count).fill(1);
  const gone = new Array<boolean>(count).fill(false);
  let at = start;
  let speed = 0;
  let target = start;
  let aim = start;
  let held = false;
  let swing = 0;
  let swinging = 0;

  const total = () => room.reduce((sum, one) => sum + one, 0);
  const slot = (index: number) => {
    let sum = 0;
    for (let i = 0; i < index; i += 1) sum += room[i]!;
    return sum;
  };
  const wrap = (value: number, size: number) =>
    size > 0 ? ((value % size) + size) % size : 0;
  /** Places from the front, negative on the left. */
  const offset = (index: number) => {
    const size = total();
    const left = Math.min(ON_THE_LEFT, size * 0.4);
    const ahead = wrap(slot(index) - at, size);
    return ahead > size - left ? ahead - size : ahead;
  };
  const nearestTo = (where: number) => {
    const size = total();
    let best = -1;
    let least = Infinity;
    for (let i = 0; i < count; i += 1) {
      if (gone[i]) continue;
      const ahead = wrap(slot(i) - where, size);
      const far = Math.min(ahead, size - ahead);
      if (far < least - 1e-9) [best, least] = [i, far];
    }
    return best;
  };
  const head = (index: number, from = at) => {
    aim = index;
    const size = total();
    const ahead = wrap(slot(index) - from, size);
    target = from + (ahead > size / 2 ? ahead - size : ahead);
  };

  return {
    /** No sliding: every move is a jump. */
    still: false,
    offset,
    position: () => wrap(at, total()),
    taken: (index: number) => gone[index] ?? false,
    /** How much of its place it still takes. */
    room: (index: number) => room[index] ?? 0,
    /** Sideways push of a hem one metre down, in metres. */
    swing: () => swing,
    /** The one in front, or on its way there. */
    front: () => (held ? nearestTo(at) : aim),
    held: () => held,
    /** At rest under the front hook; its cloth may still sway a little. */
    arrived: () => !held && at === target,
    goTo(index: number) {
      if (index < 0 || index >= count) return;
      held = false;
      if (gone[index]) {
        // Back on its hook: those after it make room, you stay where you are.
        const here = wrap(at, total());
        const before = slot(index);
        gone[index] = false;
        const grown = 1 - room[index]!;
        room[index] = 1;
        at = here > before + 1e-6 ? here + grown : here;
      }
      head(index);
    },
    /** One along, past any that were taken. */
    next(way: 1 | -1) {
      for (let k = 1; k <= count; k += 1) {
        const index = wrap(aim + way * k, count);
        if (gone[index]) continue;
        head(index);
        return;
      }
    },
    grab() {
      held = true;
      speed = 0;
    },
    /** Pull the row along by so many places. */
    drag(places: number) {
      at += places;
    },
    /** Let go at a speed in places a second: it carries on, then settles. */
    release(pace: number) {
      held = false;
      speed = Math.max(-26, Math.min(26, pace));
      const landing = at + speed * 0.17;
      const index = nearestTo(landing);
      if (index < 0) return;
      const size = total();
      const ahead = wrap(slot(index) - landing, size);
      aim = index;
      target = landing + (ahead > size / 2 ? ahead - size : ahead);
    },
    take(index: number) {
      if (gone[index] || gone.filter((one) => !one).length < 2) return;
      gone[index] = true;
      if (aim !== index) return;
      for (let k = 1; k <= count; k += 1) {
        const following = wrap(index + k, count);
        if (gone[following]) continue;
        aim = following;
        return;
      }
    },
    step(seconds: number): boolean {
      const dt = Math.min(seconds, 0.05);
      let moving = held;
      for (let i = 0; i < count; i += 1) {
        if (!gone[i] || room[i] === 0) continue;
        const less = this.still ? room[i]! : Math.min(room[i]!, dt / CLOSING);
        const size = total();
        const here = wrap(at, size);
        const laps = at - here;
        const past = here > slot(i) + 1e-6;
        room[i] = room[i]! - less;
        if (room[i]! < 1e-9) room[i] = 0;
        const now = past ? here - less : here;
        const change = now + (laps / size) * total() - at;
        at += change;
        target += change;
        moving = true;
      }
      if (count === 0) return false;
      if (!held) head(aim, target);
      if (this.still && !held) {
        const jumped = Math.abs(target - at) > 1e-9;
        at = target;
        speed = swing = swinging = 0;
        return moving || jumped;
      }
      const before = speed;
      if (!held) {
        // Pulled in without overshooting, in small even steps.
        const parts = Math.max(1, Math.ceil(dt / 0.008));
        for (let k = 0; k < parts; k += 1) {
          speed +=
            ((target - at) * PULL - speed * 2 * Math.sqrt(PULL)) * (dt / parts);
          at += speed * (dt / parts);
        }
        if (Math.abs(target - at) < 5e-4 && Math.abs(speed) < 4e-3) {
          at = target;
          speed = 0;
        } else moving = true;
      }
      // The cloth is left behind by every change of speed, then swings out.
      swinging +=
        (-swing * SWING * SWING - swinging * 2 * 0.2 * SWING) * dt -
        (speed - before) * 0.05;
      swing = Math.max(-0.13, Math.min(0.13, swing + swinging * dt));
      if (Math.abs(swing) < 6e-4 && Math.abs(swinging) < 4e-3)
        swing = swinging = 0;
      else moving = true;
      return moving;
    },
  };
}
