import { useEffect, useRef, useState } from "react";
import { registerStill } from "../lib/still";
import { getSceneBudget, startAmbientLoop } from "../../lib/graphicsBudget";
import { prefersReducedMotion } from "../../lib/motion";
import { createCanvasHole } from "./canvas2d";
import { rayTier } from "./tier";
import { paintBackdrop, type Backdrop } from "./texture";
import {
  createGl,
  disposeGl,
  drawGl,
  uploadBackdrop,
  type GlState,
  type HoleColours,
} from "./webgl";

type Placement = {
  /** Hole centre as fractions of the canvas, for wide and narrow layouts. */
  wide: readonly [number, number];
  narrow: readonly [number, number];
  /** Disk size as a fraction of the canvas's shorter side. */
  size: number;
};

/** Every black hole on the site is drawn this much larger than its layout's base size. */
const HOLE_SCALE = 1;

const DEFAULT_COLOURS: HoleColours = {
  hot: [1.0, 0.84, 0.5],
  warm: [0.92, 0.36, 0.14],
};

function hex(value: string): [number, number, number] {
  const n = Number.parseInt(value.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function coloursFor(tint?: string): HoleColours {
  if (!tint) return DEFAULT_COLOURS;
  const [r, g, b] = hex(tint);
  return {
    hot: [r * 0.6 + 0.4, g * 0.6 + 0.4, b * 0.6 + 0.4],
    warm: [r * 0.75, g * 0.55, b * 0.6],
  };
}

function canUseWebGl() {
  if (typeof window === "undefined") return false;
  return !prefersReducedMotion() && rayTier() === "live";
}

/** Dynamic resolution: render-buffer scale, relative to `ratio()`. */
const MIN_SCALE = 0.55;
/** A draw interval this much over the budget's counts as a slow frame. */
const SLOW = 1.35;
/** Slow frames in a row before the resolution steps down. */
const SLOW_RUN = 12;
/** Steps down at the floor, still slow, before the 2D hole takes over. */
const GIVE_UP = 1;

/**
 * The black hole. Any device with hardware WebGL gets the lensing shader,
 * phones included (see tier.ts): phones start at screen resolution, every
 * device steps its resolution down while frames run late, and one that is
 * still slow at the floor switches to the 2D simulation for good. Software
 * WebGL, small phones and data saver get the 2D simulation; reduced motion
 * or the "still" graphics budget get one frame. Purely decorative: the
 * surrounding page carries every word and link.
 */
export function Horizon({
  backdrop,
  placement,
  tint,
  className = "",
  pointer = false,
}: {
  backdrop: Backdrop;
  placement: Placement;
  tint?: string;
  className?: string;
  pointer?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  // Set once the shader proved too slow here: the 2D hole takes over (on a
  // fresh canvas, since one that has held WebGL can't give a 2D context).
  const [flat, setFlat] = useState(false);
  const backdropKey = backdrop.kind === "mark" ? "mark" : backdrop.src;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const colours = coloursFor(tint);
    const wide = () => canvas.clientWidth >= 760;
    const centre = () => (wide() ? placement.wide : placement.narrow);
    let disposed = false;
    let stopLoop: (() => void) | null = null;
    let paintTimer = 0;
    let lastNow = performance.now();
    let time = 0;
    let pointerX = 0;
    let pointerY = 0;
    let easedX = 0;
    let easedY = 0;

    // The black hole is a focal scene, not wallpaper: it takes the viewer
    // budget (a steady 30 fps, evenly paced on 60 Hz screens) instead of the
    // ambient 20 fps that made its motion step.
    const SCENE = "viewer" as const;
    const animate = () => getSceneBudget(SCENE).animate;
    // The black hole is the page's focal point: never below the screen's own
    // resolution (the ambient budget's 0.75x left its edges soft and
    // stepped). "Full" still allows more, and a slow machine still drops
    // to the 2D renderer's pace through the budget's fps and adaptation.
    const ratio = () =>
      Math.min(
        window.devicePixelRatio || 1,
        Math.min(1.5, Math.max(1, getSceneBudget(SCENE).maxPixelRatio)),
      );

    // ---------- WebGL path ----------
    let gl: GlState | null = !flat && canUseWebGl() ? createGl(canvas) : null;
    let lost = false;

    if (gl) {
      canvas.dataset.mode = "webgl";
      const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      // Phones start at one buffer pixel per CSS pixel (their screens are
      // 2-3x denser; the shader's edges are anti-aliased per pixel).
      let scale = coarse ? 1 / ratio() : 1;
      let lateMs = 0;
      let slow = 0;
      let floored = 0;
      const sizeGl = () => {
        const r = ratio() * scale;
        canvas.width = Math.max(2, Math.round(canvas.clientWidth * r));
        canvas.height = Math.max(2, Math.round(canvas.clientHeight * r));
      };
      const repaint = async () => {
        if (!gl || lost) return;
        const texture = await paintBackdrop(
          canvas.width,
          canvas.height,
          centre(),
          backdrop,
          backdrop.kind === "mark" ? 0.5 : 0.95,
        );
        if (!disposed && gl && !lost) {
          uploadBackdrop(gl, texture);
          frame(performance.now(), true);
        }
      };
      const frame = (now: number, force = false) => {
        if (!gl || lost) return;
        const gapMs = now - lastNow;
        const dt = Math.min(0.1, Math.max(0, gapMs / 1000));
        lastNow = now;
        if (animate() || force) time += animate() ? dt : 0;
        // Late frames: draws further apart than the budget asks for. Gaps
        // over 150 ms are a pause (offscreen, hidden tab), not the GPU.
        if (!force && animate() && gapMs > 0 && gapMs < 150) {
          const target = 1000 / Math.min(60, getSceneBudget(SCENE).fps);
          lateMs = lateMs * 0.85 + gapMs * 0.15;
          slow = lateMs > target * SLOW ? slow + 1 : 0;
          if (slow > SLOW_RUN) {
            slow = 0;
            lateMs = target;
            const floor = MIN_SCALE / ratio();
            if (scale <= floor + 1e-3) {
              if (++floored >= GIVE_UP) {
                setFlat(true);
                return;
              }
            } else {
              scale = Math.max(floor, scale * 0.75);
              sizeGl();
              void repaint();
            }
          }
        }
        // Time-based easing: the same feel at any frame rate.
        const follow = 1 - Math.exp(-dt * 2.4);
        easedX += (pointerX - easedX) * follow;
        easedY += (pointerY - easedY) * follow;
        const [cx, cy] = centre();
        const short = Math.min(canvas.width, canvas.height);
        drawGl(gl, {
          width: canvas.width,
          height: canvas.height,
          // Fixed in place: the hole never follows the pointer.
          centre: [cx, cy],
          // A black hole's size doesn't pulse; the disk's brightness flickers instead (shader).
          radius: short * placement.size * 0.17 * HOLE_SCALE,
          time,
          tilt: 0.2,
          // A slow drift of the sky behind it, plus the pointer where allowed.
          shift: [
            Math.sin(time * 0.11) * 1.4 + easedX * 4,
            Math.cos(time * 0.083) * 0.9 - easedY * 3,
          ],
          colours,
        });
      };
      sizeGl();
      void repaint();
      const unregisterStill = registerStill(canvas, () =>
        frame(performance.now(), true),
      );
      // The GPU path spins as smoothly as the budget allows.
      stopLoop = startAmbientLoop((now) => frame(now), {
        element: canvas,
        fps: 60,
        scene: SCENE,
      });
      const onResize = () => {
        window.clearTimeout(paintTimer);
        paintTimer = window.setTimeout(() => {
          sizeGl();
          void repaint();
        }, 160);
      };
      const observer = new ResizeObserver(onResize);
      observer.observe(canvas);
      const onMove = (event: PointerEvent) => {
        pointerX = event.clientX / window.innerWidth - 0.5;
        pointerY = event.clientY / window.innerHeight - 0.5;
      };
      if (pointer)
        window.addEventListener("pointermove", onMove, { passive: true });
      const onLost = (event: Event) => {
        event.preventDefault();
        lost = true;
      };
      const onRestored = () => {
        lost = false;
        gl = createGl(canvas);
        if (gl) {
          sizeGl();
          void repaint();
        }
      };
      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
      return () => {
        disposed = true;
        stopLoop?.();
        unregisterStill();
        observer.disconnect();
        window.clearTimeout(paintTimer);
        window.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("webglcontextlost", onLost);
        canvas.removeEventListener("webglcontextrestored", onRestored);
        disposeGl(gl);
        gl = null;
      };
    }

    // ---------- 2D path ----------
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    canvas.dataset.mode = animate() ? "canvas" : "still";
    const hole = createCanvasHole(
      ctx,
      centre,
      () =>
        Math.min(canvas.clientWidth, canvas.clientHeight) *
        placement.size *
        0.5 *
        HOLE_SCALE,
    );
    const size2d = () => {
      const r = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.max(2, Math.round(width * r));
      canvas.height = Math.max(2, Math.round(height * r));
      ctx.setTransform(r, 0, 0, r, 0, 0);
      hole.resize(width, height);
    };
    const repaint2d = async () => {
      const image = await paintBackdrop(
        canvas.clientWidth,
        canvas.clientHeight,
        centre(),
        backdrop,
        backdrop.kind === "mark" ? 0.32 : 0.85,
      );
      if (disposed) return;
      hole.setBackdrop(image);
      hole.draw(0);
    };
    size2d();
    hole.draw(0);
    void repaint2d();
    stopLoop = startAmbientLoop(
      (now) => {
        const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;
        hole.draw(dt);
      },
      { element: canvas, fps: 30, scene: SCENE },
    );
    const observer = new ResizeObserver(() => {
      window.clearTimeout(paintTimer);
      paintTimer = window.setTimeout(() => {
        size2d();
        void repaint2d();
      }, 160);
    });
    observer.observe(canvas);
    return () => {
      disposed = true;
      stopLoop?.();
      observer.disconnect();
      window.clearTimeout(paintTimer);
    };
    // The placement object is static per call site.
  }, [backdropKey, tint, pointer, flat]);

  return (
    <canvas
      key={flat ? "flat" : "gl"}
      ref={ref}
      className={`horizon ${className}`}
      aria-hidden="true"
    />
  );
}
