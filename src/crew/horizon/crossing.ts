import { prefersReducedMotion } from "../../lib/motion";
import { editorials } from "../data/editorial";
import { pullPieces } from "../lib/pullIn";
import { fall, hear } from "../sound/sound";
import { createPassage, OPENING } from "../world/passage";
import type { WorldId } from "../world/scene";

/**
 * From the black hole into the worlds, in one movement: the page falls in, the
 * hole swells to take the screen, and what is inside it is already the first
 * art: its things circling, its tunnel opening up (world/passage.ts). You go
 * down that until the world is ready and it opens onto it.
 *
 * One 2D canvas over everything, drawn only while it lasts. It takes no
 * presses and no focus; whatever is under it can be closed as usual.
 */
export type Crossing = {
  /** The screen is all covered: what is under it can change. */
  dark: Promise<void>;
  /** What comes next is ready. Resolves as the tunnel opens onto it. */
  arrive: () => Promise<void>;
  cancel: () => void;
};

/** Seconds the page takes to fall in. */
const SWALLOW = 0.8;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function startCrossing(
  origin: { x: number; y: number },
  /** What falls in: the page, or the dialog this was started from. */
  root: HTMLElement | null,
  to: WorldId,
): Crossing | null {
  if (prefersReducedMotion() || typeof document.body.animate !== "function")
    return null;
  const canvas = document.createElement("canvas");
  canvas.className = "crossing";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const passage = createPassage(canvas);
  const ctx = canvas.getContext("2d");
  if (!passage || !ctx) {
    canvas.remove();
    return null;
  }

  const middle = { x: innerWidth / 2, y: innerHeight * 0.44 };
  const reach = Math.hypot(innerWidth, innerHeight);
  const tints = editorials.map((item) => item.tint);

  if (root) pullPieces(root, origin, "in", SWALLOW * 1000 - 60, "crossing");
  fall(SWALLOW, true);

  let frame = 0;
  let clearing = 0;
  let start = 0;
  let last = 0;
  let over = false;
  let isDark: () => void = () => undefined;
  let isClearing: () => void = () => undefined;
  const dark = new Promise<void>((resolve) => {
    isDark = resolve;
  });
  const cleared = new Promise<void>((resolve) => {
    isClearing = resolve;
  });

  /** The page behind is whole again, out of sight. */
  const letGo = () => {
    for (const it of root?.getAnimations?.({ subtree: true }) ?? [])
      if (it.id === "crossing") it.cancel();
  };
  const stop = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(clearing);
    window.clearTimeout(watchdog);
    passage.dispose();
    canvas.remove();
    hear("crossing", null);
    letGo();
    isDark();
    isClearing();
  };

  /** The hole, swelling from where it was pressed to all of the screen. */
  const swallow = (now: number) => {
    start ||= now;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const t = Math.min(1, (now - start) / 1000 / SWALLOW);
    const x = mix(origin.x, middle.x, t * t);
    const y = mix(origin.y, middle.y, t * t);
    const r = 34 * Math.min(1, t * 5 + 0.3) + reach * t ** 3.2;
    passage.near(to, 1, Math.max(0, (t - 0.25) / 0.75) ** 1.3, { x, y, r }, dt);
    // Its ring of light, in the five arts' colours.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.75 * Math.min(1, t * 6);
    ctx.lineWidth = 2.5 + 4 * t;
    tints.forEach((tint, i) => {
      const turn = t * 9 * (1 + i * 0.16) + i * 1.257;
      ctx.strokeStyle = tint;
      ctx.beginPath();
      ctx.arc(x, y, r + 3 + i * 4, turn, turn + 1.5);
      ctx.stroke();
    });
    ctx.restore();
    hear("crossing", { near: 0.5 + 0.45 * t, tension: t, inside: 0 });
    if (t < 1) {
      frame = requestAnimationFrame(swallow);
      return;
    }
    hear("crossing", null);
    void passage.enter(to).then(() => {
      isClearing();
      clearing = window.setTimeout(stop, (OPENING + 0.15) * 1000);
    });
    letGo();
    isDark();
  };
  frame = requestAnimationFrame(swallow);
  // A tab in the background has no frames: never left over the page.
  const watchdog = window.setTimeout(stop, 14_000);

  return {
    dark,
    arrive: () => {
      void passage.arrive();
      return cleared;
    },
    cancel: stop,
  };
}
