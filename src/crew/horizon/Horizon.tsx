import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { createResolutionControl } from "./adapt";
import { registerStill } from "../lib/still";
import { getSceneBudget, startAmbientLoop } from "../../lib/graphicsBudget";
import { prefersReducedMotion } from "../../lib/motion";
import { createCanvasHole } from "./canvas2d";
import { contextFor } from "./fullscreenGl";
import { createFlares } from "./flare";
import { rayTier } from "./tier";
import { paintBackdrop, type Backdrop } from "./texture";
import {
  createGlAsync,
  disposeGl,
  drawGl,
  HERO_POWER,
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

/** Runs `start` once the page has been painted at least once: opening WebGL
 *  blocks, and on a first visit the words must not wait for the hole. */
function afterFirstPaint(start: () => void): () => void {
  if (
    typeof performance.getEntriesByName !== "function" ||
    performance.getEntriesByName("first-contentful-paint").length > 0
  ) {
    start();
    return () => undefined;
  }
  let timer = 0;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    start();
  };
  const frame = requestAnimationFrame(() => {
    timer = window.setTimeout(go, 0);
  });
  // A page opened in a background tab has no frames.
  const late = window.setTimeout(go, 600);
  return () => {
    done = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    window.clearTimeout(late);
  };
}

/** Dynamic resolution: lowest render-buffer scale, in CSS pixels (0.8 = 80%
 *  of the canvas's CSS size). Kept high so people who stay on the page a long
 *  time never see a visibly soft hole; past this it's the 2D fallback + retry. */
const MIN_SCALE = 0.8;
/** Too slow even there: it stays live, as soft as this at most and drawn every
 *  other time, rather than turning into a different picture. */
const EASED_SCALE = 0.6;
const EASED_MS = 30_000;
/** After falling back to the 2D hole for want of a graphics context, try the
 *  shader again this much later, then twice as long each time, up to the
 *  longest wait. */
const RETRY_MS = 30_000;
const RETRY_MAX_MS = 300_000;
/** A lost graphics context usually comes back at once. After this long
 *  without it, the 2D hole takes over (and tries the shader again later). */
const LOST_MS = 4_000;

/**
 * The black hole. Any device with hardware WebGL gets the lensing shader,
 * phones included (see tier.ts): phones start at screen resolution, every
 * device steps its resolution down while frames run late and back up once
 * they are on time again (adapt.ts), and one that stays slow at the floor
 * is drawn softer and less often, but never swapped for another. Software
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
  feed,
}: {
  backdrop: Backdrop;
  placement: Placement;
  tint?: string;
  className?: string;
  pointer?: boolean;
  /** A tint the disk is taking on for now, such as the print being pointed
   *  at; null for its own colours. Read every frame, so nothing re-renders. */
  feed?: RefObject<string | null>;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  // Set when there is no graphics context here: the 2D hole takes over (on a
  // fresh canvas, since one that has held WebGL can't give a 2D context).
  const [flat, setFlat] = useState(false);
  // How many times the 2D hole has handed back to the shader.
  const retries = useRef(0);
  // Set if this browser can't build the shader at all: 2D from then on.
  const glFailed = useRef(false);
  const backdropKey = backdrop.kind === "art" ? backdrop.src : backdrop.kind;

  const scene = () => {
    const canvas = ref.current;
    if (!canvas) return undefined;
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
    const flares = createFlares();
    const own = coloursFor(tint);
    // What the disk is burning now, on its way to what it is being fed.
    const burning = { hot: [...own.hot], warm: [...own.warm] } as HoleColours;
    const burn = (dt: number) => {
      const to = feed?.current ? coloursFor(feed.current) : own;
      const step = 1 - Math.exp(-dt * 3.2);
      for (const tone of ["hot", "warm"] as const)
        for (let i = 0; i < 3; i += 1)
          burning[tone][i]! += (to[tone][i]! - burning[tone][i]!) * step;
      return burning;
    };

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
    // The shader compiles off the main thread (createGlAsync); everything
    // below runs unchanged once it is ready.
    const tier =
      flat || glFailed.current || prefersReducedMotion()
        ? null
        : rayTier(() => contextFor(canvas, HERO_POWER));
    if (tier === "software") {
      // The canvas has given its context away: the 2D hole needs a new one.
      glFailed.current = true;
      setFlat(true);
      return undefined;
    }
    if (tier === "live") {
      canvas.dataset.mode = "webgl";
      let gl: GlState | null = null;
      let lost = false;
      let teardown: (() => void) | null = null;
      let lostTimer = 0;
      const begin = () => {
        const coarse =
          window.matchMedia?.("(pointer: coarse)").matches ?? false;
        // Phones start at one buffer pixel per CSS pixel (their screens are
        // 2-3x denser; the shader's edges are anti-aliased per pixel).
        const control = createResolutionControl({
          start: coarse ? 1 / ratio() : 1,
          floor: MIN_SCALE / ratio(),
        });
        let eased = false;
        let easedUntil = 0;
        let skipped = false;
        const sizeGl = () => {
          const r = eased
            ? Math.min(EASED_SCALE, ratio())
            : ratio() * control.scale;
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
          skipped = eased && !force && !skipped;
          if (skipped) return;
          const gapMs = now - lastNow;
          const dt = Math.min(0.1, Math.max(0, gapMs / 1000));
          lastNow = now;
          if (animate() || force) time += animate() ? dt : 0;
          // Late frames: draws further apart than the budget asks for. The
          // resolution follows the machine both ways (adapt.ts).
          if (!force && animate()) {
            const target = 1000 / Math.min(60, getSceneBudget(SCENE).fps);
            const decision = control.observe(gapMs, target);
            if (decision === "give-up") {
              easedUntil = now + EASED_MS;
              eased = true;
              sizeGl();
              void repaint();
            } else if (eased && now > easedUntil) {
              eased = false;
              sizeGl();
              void repaint();
            } else if (decision) {
              sizeGl();
              void repaint();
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
            pixel: canvas.width / Math.max(1, canvas.clientWidth),
            // Fixed in place: the hole never follows the pointer.
            centre: [cx, cy],
            // A black hole's size doesn't pulse; the disk's brightness flickers instead (shader).
            radius: short * placement.size * 0.17 * HOLE_SCALE,
            time,
            // You drift a little above and below the disk's plane, and the
            // pointer takes you further: its far side opens and closes.
            tilt: 0.2 + 0.03 * Math.sin(time * 0.17) - easedY * 0.14,
            flare: flares.at(time),
            // A slow drift of the sky behind it, plus the pointer where allowed.
            shift: [
              Math.sin(time * 0.11) * 1.4 + easedX * 4,
              Math.cos(time * 0.083) * 0.9 - easedY * 3,
            ],
            colours: burn(dt),
          });
          if (canvas.dataset.lit === undefined) canvas.dataset.lit = "";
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
        // A touch on the hole (not on anything over it) throws something in.
        const onDown = (event: PointerEvent) => {
          const target = event.target as Element | null;
          if (!animate() || target?.closest("a, button, input, label")) return;
          const box = canvas.getBoundingClientRect();
          const [cx, cy] = centre();
          const away = Math.hypot(
            event.clientX - box.left - cx * box.width,
            event.clientY - box.top - cy * box.height,
          );
          if (away < Math.min(box.width, box.height) * placement.size * 0.55)
            flares.strike(time);
        };
        if (pointer) {
          window.addEventListener("pointermove", onMove, { passive: true });
          window.addEventListener("pointerdown", onDown, { passive: true });
        }
        const onLost = (event: Event) => {
          event.preventDefault();
          lost = true;
          // Nothing is drawn any more: back to the hole made of CSS, instead
          // of an empty space, until the context returns.
          delete canvas.dataset.lit;
          window.clearTimeout(lostTimer);
          lostTimer = window.setTimeout(() => setFlat(true), LOST_MS);
        };
        const onRestored = () => {
          void createGlAsync(canvas).then((restored) => {
            if (disposed) return disposeGl(restored);
            lost = false;
            gl = restored;
            if (gl) {
              window.clearTimeout(lostTimer);
              sizeGl();
              void repaint();
            }
          });
        };
        canvas.addEventListener("webglcontextlost", onLost);
        canvas.addEventListener("webglcontextrestored", onRestored);
        teardown = () => {
          stopLoop?.();
          unregisterStill();
          observer.disconnect();
          window.clearTimeout(paintTimer);
          window.clearTimeout(lostTimer);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerdown", onDown);
          canvas.removeEventListener("webglcontextlost", onLost);
          canvas.removeEventListener("webglcontextrestored", onRestored);
          disposeGl(gl);
          gl = null;
        };
      };
      void createGlAsync(canvas).then((ready) => {
        if (disposed) return disposeGl(ready);
        if (!ready) {
          // No working WebGL after all: the 2D hole, on a fresh canvas. For
          // good, unless the context was only lost on the way.
          glFailed.current =
            contextFor(canvas, HERO_POWER)?.isContextLost() !== true;
          setFlat(true);
          return;
        }
        gl = ready;
        begin();
      });
      return () => {
        disposed = true;
        teardown?.();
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
    canvas.dataset.lit = "";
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
    // Fell back because the graphics context went away: give the shader
    // another go later, while visible.
    let retryTimer = 0;
    const retry = () => {
      if (disposed) return;
      if (document.hidden) {
        document.addEventListener("visibilitychange", retry, { once: true });
        return;
      }
      retries.current += 1;
      setFlat(false);
    };
    if (flat && !glFailed.current)
      retryTimer = window.setTimeout(
        retry,
        Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** retries.current),
      );
    return () => {
      disposed = true;
      stopLoop?.();
      observer.disconnect();
      window.clearTimeout(paintTimer);
      window.clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", retry);
    };
  };

  useEffect(() => {
    let stop: (() => void) | undefined;
    const cancel = afterFirstPaint(() => {
      stop = scene();
    });
    return () => {
      cancel();
      stop?.();
    };
    // The placement object is static per call site.
  }, [backdropKey, tint, pointer, flat]);

  return (
    <>
      <canvas
        key={flat ? "flat" : "gl"}
        ref={ref}
        className={`horizon ${className}`}
        aria-hidden="true"
      />
      {/* The hole before the hole: drawn by CSS, so it is in the page's first
          paint while the graphics driver spends a second on the shader. The
          canvas takes over once it has drawn (crew.css, .horizon-first). */}
      <span
        className={`horizon-first ${className}`}
        aria-hidden="true"
        style={
          {
            "--wide-x": placement.wide[0],
            "--wide-y": placement.wide[1],
            "--narrow-x": placement.narrow[0],
            "--narrow-y": placement.narrow[1],
            "--size": placement.size,
            ...(tint ? { "--burn": tint } : {}),
          } as CSSProperties
        }
      />
    </>
  );
}
