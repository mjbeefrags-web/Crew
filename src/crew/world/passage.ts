import { prefersReducedMotion } from "../../lib/motion";
import { hear } from "../sound/sound";
import { artOf } from "./art";
import { LAWS, type Law } from "./laws";
import cut from "./scenes.json";
import type { WorldId } from "./scene";

/**
 * From one art into the next, through the black hole. Everything here is the
 * art you are going to:
 *
 *  - `near`: as you come up to a hole its gravity is already holding things
 *    out of the next print. They swing out from behind the shadow and circle
 *    it, and the rim of the shadow is lit in that print's colours.
 *  - `fall`: they spiral back in, the shadow opens, and there is a tunnel in
 *    it, made of the next print's own pattern: its petals, its swirl, its
 *    screens, its zigzags, its clouds.
 *  - `enter`: down the tunnel, with the print's objects flying past, until
 *    the world is ready; then the far end opens in that same shape and you are
 *    inside.
 *
 * A 2D canvas over the world, drawn only while any of this is going on.
 */
export type Hole = { x: number; y: number; r: number };
export type Passage = {
  /** 0 (far off) to 1 (at the hole); `falling` 0 to 1 past it. */
  near(
    id: WorldId,
    amount: number,
    falling: number,
    hole: Hole,
    dt: number,
  ): void;
  /** Down the tunnel. `open`: it opens from the middle first. Resolves as the
   *  far end starts to open, which takes OPENING seconds. */
  enter(id: WorldId, open?: boolean): Promise<void>;
  /** The world behind is ready: the same promise. */
  arrive(): Promise<void>;
  dispose(): void;
};

/** Seconds: at least this long in the tunnel, never longer, and to open. */
const LEAST = 0.75;
const MOST = 9;
export const OPENING = 0.75;
/** The bands: how much wider each is than the last, and how small they start. */
const STEP = 1.42;
const FIRST = 9;
/** Bands a second past any point. No faster: it must never flicker. */
const SPEED = 2.6;

const INK = "#0e0a12";
const CREAM = "#f5ecd4";
const PINK = "#fa369e";
const ORANGE = "#ff7312";
const YELLOW = "#ffc41a";
const PURPLE = "#9442eb";
const TEAL = "#21c2bf";
const LIME = "#9ee64d";

type Look = {
  colours: readonly string[];
  /** The band's shape: how far out it is at this angle, about 1. */
  bend: (angle: number, band: number, time: number) => number;
  /** How far the shape turns as it grows: this is what makes a swirl. */
  twist: number;
};
const LOOKS: Record<Law, Look> = {
  // The sunburst behind the hourglass.
  time: {
    colours: [PINK, ORANGE, YELLOW, ORANGE],
    bend: (a, _, t) => 1 + 0.17 * Math.sin(a * 9) + 0.06 * Math.sin(a * 4 - t),
    twist: 0.1,
  },
  // The green whirlpool.
  eyes: {
    colours: [TEAL, LIME, CREAM, LIME],
    bend: (a) => 1 + 0.2 * Math.sin(a * 6),
    twist: 0.85,
  },
  // Screens within screens.
  channels: {
    colours: [PURPLE, TEAL, PINK, YELLOW],
    bend: (a) =>
      1.06 /
      (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a) * 1.18) ** 5) ** 0.2,
    twist: 0.16,
  },
  // The zigzags round the headphones.
  beat: {
    colours: [INK, PINK, INK, TEAL, INK, YELLOW, INK, PURPLE],
    bend: (a) =>
      1 + 0.2 * Math.abs((((a * 14) / (Math.PI * 2)) % 1) * 2 - 1) - 0.1,
    twist: 0,
  },
  // Clouds, and a sky full of tabs.
  tabs: {
    colours: [PURPLE, PINK, YELLOW, LIME, TEAL],
    bend: (a) => 0.9 + 0.24 * Math.abs(Math.sin(a * 3.5)),
    twist: 0.3,
  },
};

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The same scattered numbers every time. */
const scatter = (i: number, by: number) => (i * by) % 1;

type Snippet = { x: number; y: number; w: number; h: number };
/** The print's own loose objects, as places on its sheet of cutouts. */
function snippetsOf(id: WorldId): Snippet[] {
  const { cutouts, drift } = cut[id] as unknown as {
    cutouts: Record<string, { uv: number[] }>;
    drift: string[];
  };
  return [...new Set(drift)].map((name) => {
    const [x0, y0, x1, y1] = cutouts[name]!.uv as [
      number,
      number,
      number,
      number,
    ];
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
}

export function createPassage(canvas: HTMLCanvasElement): Passage | null {
  const ctx = canvas.getContext("2d");
  if (!ctx || prefersReducedMotion()) return null;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const count = coarse ? 18 : 28;

  let width = 0;
  let height = 0;
  let reach = 0;
  const fit = () => {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    reach = Math.hypot(width, height) / 2;
    const ratio = Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  fit();
  const sizes =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
  sizes?.observe(canvas);

  let id: WorldId | null = null;
  let look = LOOKS.time;
  let sheet: HTMLImageElement | null = null;
  let snippets: Snippet[] = [];
  const dress = (next: WorldId) => {
    if (next === id) return;
    id = next;
    look = LOOKS[LAWS[next]];
    sheet = null;
    snippets = snippetsOf(next);
    void artOf(next).then(
      (image) => {
        if (id === next) sheet = image;
      },
      () => undefined,
    );
  };

  let time = 0;
  let bands = 0;
  let clean = true;
  let frame = 0;
  let hole: Hole = { x: width / 2, y: height / 2, r: 0 };
  // Things on their way past, from far off (1) to beside you (0).
  const depths = Array.from({ length: count }, (_, i) => scatter(i, 0.7549));

  const wipe = () => {
    ctx.clearRect(0, 0, width, height);
    clean = true;
  };

  /** One band's outline, into the current path. */
  const trace = (r: number, band: number) => {
    const turn = look.twist * Math.log(r) + band * 0.35;
    const steps = 84;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      // The turn is in the shape, not the point, so a band never has a seam.
      const out = r * look.bend(a + turn, band, time);
      const x = hole.x + Math.cos(a) * out;
      const y = hole.y + Math.sin(a) * out;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  };

  /** The tunnel, out to `edge`. `dark`: how much of its middle is unlit. */
  const tunnel = (edge: number, dark: number, light: number) => {
    const newest = Math.floor(bands);
    const { colours } = look;
    let oldest = newest;
    while (FIRST * STEP ** (bands - oldest) < edge * 1.3) oldest -= 1;
    const colour = (band: number) =>
      colours[((band % colours.length) + colours.length) % colours.length]!;
    ctx.fillStyle = colour(oldest - 1);
    ctx.fillRect(hole.x - edge, hole.y - edge, edge * 2, edge * 2);
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    for (let band = oldest; band <= newest; band += 1) {
      const r = FIRST * STEP ** (bands - band);
      ctx.beginPath();
      trace(r, band);
      ctx.fillStyle = colour(band);
      ctx.fill();
      // Inked, like everything else in the prints.
      ctx.lineWidth = Math.min(9, r * 0.02);
      ctx.stroke();
    }
    // It goes back into the dark.
    const depth = ctx.createRadialGradient(
      hole.x,
      hole.y,
      0,
      hole.x,
      hole.y,
      edge,
    );
    depth.addColorStop(0, "rgba(6, 3, 10, 1)");
    depth.addColorStop(clamp(dark * 0.8), "rgba(6, 3, 10, 0.96)");
    depth.addColorStop(clamp(dark + 0.3), "rgba(6, 3, 10, 0.32)");
    depth.addColorStop(1, "rgba(6, 3, 10, 0)");
    ctx.fillStyle = depth;
    ctx.fillRect(hole.x - edge, hole.y - edge, edge * 2, edge * 2);
    if (light <= 0) return;
    // And there is something at the end of it.
    const glow = ctx.createRadialGradient(
      hole.x,
      hole.y,
      0,
      hole.x,
      hole.y,
      edge * (0.12 + 0.5 * light),
    );
    glow.addColorStop(0, `rgba(255, 248, 230, ${light})`);
    glow.addColorStop(0.25, `rgba(255, 226, 160, ${light * 0.7})`);
    glow.addColorStop(1, "rgba(255, 190, 90, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(hole.x - edge, hole.y - edge, edge * 2, edge * 2);
  };

  /** One thing out of the print, `size` across, stretched along `along`. */
  const put = (
    i: number,
    x: number,
    y: number,
    size: number,
    angle: number,
    along: number,
    long: number,
  ) => {
    const it = snippets[i % snippets.length];
    if (!it || !sheet) return;
    const sw = it.w * sheet.naturalWidth;
    const sh = it.h * sheet.naturalHeight;
    const scale = size / Math.sqrt(sw * sh);
    ctx.save();
    ctx.translate(x, y);
    if (long > 1.01) {
      ctx.rotate(along);
      ctx.scale(long, 1 / Math.sqrt(long));
      ctx.rotate(-along);
    }
    ctx.rotate(angle);
    ctx.drawImage(
      sheet,
      it.x * sheet.naturalWidth,
      it.y * sheet.naturalHeight,
      sw,
      sh,
      (-sw * scale) / 2,
      (-sh * scale) / 2,
      sw * scale,
      sh * scale,
    );
    ctx.restore();
  };

  /** Things flying past, the far ones first. */
  const stream = (dt: number, speed: number, seen: number) => {
    const order = depths.map((depth, i) => ({ depth, i }));
    for (const it of order) {
      it.depth -= dt * speed;
      if (it.depth < 0.035) it.depth += 0.965;
      depths[it.i] = it.depth;
    }
    order.sort((a, b) => b.depth - a.depth);
    for (const { depth, i } of order) {
      const angle = i * 2.39996 + time * 0.55;
      const out = (reach * (0.035 + 0.075 * scatter(i, 0.618))) / depth;
      const size = (reach * (0.022 + 0.018 * scatter(i, 0.271))) / depth;
      ctx.globalAlpha =
        seen * clamp((1 - depth) * 4) * clamp((depth - 0.035) * 22);
      put(
        i,
        hole.x + Math.cos(angle) * out,
        hole.y + Math.sin(angle) * out,
        size,
        Math.sin(i * 1.7) * 0.4 + (i % 2 ? 1 : -1) * (1 - depth) * 1.3,
        angle,
        1 + 0.5 * depth,
      );
    }
    ctx.globalAlpha = 1;
  };

  /** What the hole is holding: `out` 0 to 1 as they swing free of it. */
  const orbit = (out: number, falling: number, r: number, front: boolean) => {
    const held = coarse ? 9 : 13;
    for (let i = 0; i < held; i += 1) {
      const own = ease((out - (i / held) * 0.55) / 0.45);
      if (own <= 0) continue;
      const far = 1.28 + 1.25 * scatter(i, 0.618);
      // Falling, they are the first to go.
      const pull = ease(falling * 1.5 - scatter(i, 0.37) * 0.35);
      const at = r * mix(mix(0.8, far, own), 0.25, pull);
      const angle =
        i * 2.39996 +
        (time * 1.15) / far ** 1.5 +
        (1 - own) * 2.4 +
        pull * pull * 5;
      const depth = Math.sin(angle);
      if (depth > 0 !== front) continue;
      const lay = Math.cos(angle) * at;
      const up = depth * at * 0.5;
      const tilt = -0.2;
      const x = hole.x + lay * Math.cos(tilt) - up * Math.sin(tilt);
      const y = hole.y + lay * Math.sin(tilt) + up * Math.cos(tilt);
      const size =
        r *
        (0.3 + 0.2 * scatter(i, 0.271)) *
        (0.8 + 0.25 * depth) *
        mix(0.35, 1, own) *
        mix(1, 0.4, pull);
      ctx.globalAlpha = Math.min(1, own * 2) * clamp((1 - pull) * 4);
      put(
        i,
        x,
        y,
        size,
        Math.sin(time * 0.6 + i) * 0.35,
        Math.atan2(y - hole.y, x - hole.x),
        1 + 0.5 * (1 - own) + 1.6 * pull,
      );
    }
    ctx.globalAlpha = 1;
  };

  // The tunnel's own run: when it began, and when it began to open.
  let mode: "idle" | "in" | "out" = "idle";
  let since = 0;
  let irised = true;
  let ready = false;
  let last = 0;
  let opened: () => void = () => undefined;
  let opening = Promise.resolve();
  /** Its size where the fall began, so what it holds doesn't grow with it. */
  let rest = 0;

  const run = (now: number) => {
    frame = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    since += dt;
    // Drifts to the middle of the screen, where the way out is.
    const settle = 1 - Math.exp(-dt * 4);
    hole = {
      x: mix(hole.x, width / 2, settle),
      y: mix(hole.y, height * 0.44, settle),
      r: hole.r,
    };
    if (mode === "in" && ((ready && since > LEAST) || since > MOST)) {
      mode = "out";
      since = 0;
      opened();
    }
    const out = mode === "out" ? clamp(since / OPENING) : 0;
    bands += dt * SPEED * (1 - 0.5 * out);
    wipe();
    if (out >= 1) {
      mode = "idle";
      hear("passage", null);
      return;
    }
    clean = false;
    // Far enough to reach every corner from wherever it is.
    const edge = reach + Math.hypot(hole.x - width / 2, hole.y - height / 2);
    const light = mode === "in" ? 0.15 + 0.5 * ease(since / 0.9) : 1;
    ctx.save();
    if (!irised) {
      const t = ease(since / 0.42);
      if (t >= 1) irised = true;
      // Out of the dark, not over a world that is there already.
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, width, height);
      ctx.beginPath();
      trace(Math.max(1, edge * 1.3 * t * t), 0);
      ctx.clip();
    }
    tunnel(edge, 0.05, light);
    ctx.restore();
    if (out > 0) {
      // The far end opens, in this art's own shape.
      const r = Math.max(1, edge * 1.35 * out ** 2.2);
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      trace(r, 0);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 3 + 12 * out;
      ctx.stroke();
    }
    stream(dt, 0.62, 1 - out ** 3);
    hear("passage", { near: 0.95, tension: 1 - out, inside: 0.4 * (1 - out) });
    frame = requestAnimationFrame(run);
  };

  return {
    near(next, amount, falling, at, dt) {
      if (mode !== "idle") return;
      if (amount <= 0) {
        if (!clean) wipe();
        return;
      }
      dress(next);
      time += dt;
      bands += dt * mix(0.55, SPEED, ease(falling));
      hole = at;
      if (!falling || !rest) rest = at.r;
      wipe();
      clean = false;
      const rim = at.r * 0.985;
      // Far side: out of sight behind the shadow.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.arc(at.x, at.y, rim, 0, Math.PI * 2, true);
      ctx.clip();
      orbit(amount, falling, rest, false);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(at.x, at.y, rim, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = ease(amount * 1.4 - 0.4);
      // Before the fall only its rim is lit: there are words in the middle.
      tunnel(
        Math.min(rim, reach * 1.6),
        mix(0.7, 0.05, ease(falling * 1.3)),
        0,
      );
      ctx.restore();
      ctx.globalAlpha = 1;
      orbit(amount, falling, rest, true);
      if (falling > 0.35) stream(dt, 0.5, ease((falling - 0.35) / 0.5));
    },
    enter(next, open = false) {
      cancelAnimationFrame(frame);
      dress(next);
      if (open) hole = { x: width / 2, y: height * 0.44, r: 0 };
      mode = "in";
      since = 0;
      ready = false;
      irised = !open;
      opened();
      opening = new Promise((resolve) => {
        opened = resolve;
      });
      last = performance.now();
      frame = requestAnimationFrame(run);
      return opening;
    },
    arrive() {
      if (mode !== "in") return Promise.resolve();
      ready = true;
      // A tab in the background has no frames.
      window.setTimeout(opened, (MOST + 1) * 1000);
      return opening;
    },
    dispose() {
      cancelAnimationFrame(frame);
      sizes?.disconnect();
      mode = "idle";
      hear("passage", null);
      opened();
      wipe();
    },
  };
}
