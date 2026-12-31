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
import { isSoftwareRenderer, noteRenderer } from "../../lib/deviceTier";
import { createCanvasHole } from "./canvas2d";
import { contextFor } from "./fullscreenGl";
import { createFeast, direction, type Meal } from "./feast";
import { createFlares } from "./flare";
import { rayTier } from "./tier";
import { loadImage, paintBackdrop, type Backdrop } from "./texture";
import book from "../data/hole.json";
import { editorials } from "../data/editorial";
import {
  createGlAsync,
  disposeGl,
  drawGl,
  HERO_POWER,
  uploadBackdrop,
  uploadPaint,
  type Feasting,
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

const GAS = "/images/hole/gas.webp";
const THINGS = "/images/hole/things.webp";
/** Sharpest render buffer, in pixels per CSS pixel. */
const SHARPEST = 2;
/** The same on a phone with little memory or few cores. */
const SMALL_SHARPEST = 1.25;
/** Every screen can show 60 a second. One that refreshes faster gets its full
 *  pace once the hole has kept up for this long, and loses it for good at the
 *  first stretch of late frames. */
const STEADY_FPS = 60;
const FAST_FPS = 120;
const PROVE_MS = 5_000;

/** The two colours a print burns in, by the tint its card feeds the hole. */
const strandsOf = (tint: string): Feasting["pick"] | null => {
  const at = editorials.findIndex((editorial) => editorial.tint === tint);
  const own = Object.values(book.prints)[at];
  return own ? [direction(own[0]!), direction(own[1]!)] : null;
};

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
 * phones included (see tier.ts): it starts as sharp as the screen, and every
 * device steps its resolution down while frames run late and back up once
 * they are on time again (adapt.ts), and one that stays slow at the floor
 * is drawn softer and less often, but never swapped for another. Reduced
 * motion or the "still" graphics budget get one frame of it. Only a machine
 * without a graphics chip gets the 2D simulation. Purely decorative: the
 * surrounding page carries every word and link.
 */
export function Horizon({
  backdrop,
  placement,
  tint,
  className = "",
  pointer = false,
  feed,
  ate = false,
}: {
  backdrop: Backdrop;
  placement: Placement;
  tint?: string;
  className?: string;
  pointer?: boolean;
  /** A tint the disk is taking on for now, such as the print being pointed
   *  at; null for its own colours. Read every frame, so nothing re-renders. */
  feed?: RefObject<string | null>;
  /** CREW's own hole: it has eaten the five prints, burns in their colours,
   *  and is still eating. */
  ate?: boolean;
}) {
  const coarse =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(pointer: coarse)").matches ?? false);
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

    // The black hole is a focal scene, not wallpaper: it has a budget of its
    // own, up to the screen's full pace.
    const SCENE = "hole" as const;
    const animate = () => getSceneBudget(SCENE).animate;
    // A still one shows the disk already wound up.
    if (!animate()) time = 6;
    // As sharp as the screen, up to two pixels per CSS pixel; a slow machine
    // steps down from there (adapt.ts). Phones render at one pixel per CSS
    // pixel: the hole still looks sharp on a phone screen, and it quarters the
    // fragment work so the shader can hold a steady frame rate.
    let sharpest = coarse ? 1 : SHARPEST;
    const ratio = () =>
      Math.min(
        window.devicePixelRatio || 1,
        sharpest,
        Math.max(1, getSceneBudget(SCENE).maxPixelRatio),
      );
    // What it is eating, and whose strands are lit up.
    const small = canvas.clientWidth < 760;
    const feast = ate ? createFeast({ most: small ? 1 : 2 }) : null;
    const feasting: Feasting = {
      pick: [
        [0, 0, 1],
        [0, 0, 1],
      ],
      picked: 0,
      meals: new Float32Array(8),
      mealsAs: new Float32Array(8),
      flareTint: [1, 0.84, 0.5],
    };
    const eat = (dt: number): Feasting | null => {
      if (!feast) return null;
      const meals = feast.at(time);
      for (let i = 0; i < 2; i += 1) {
        const meal: Meal | undefined = meals[i];
        const [at, how] = [i * 4, feasting.mealsAs];
        feasting.meals[at + 3] = meal?.alpha ?? 0;
        if (!meal) continue;
        feasting.meals[at] = meal.x;
        feasting.meals[at + 1] = meal.y;
        feasting.meals[at + 2] = meal.size;
        how[at] = meal.cell;
        how[at + 1] = Math.cos(meal.turn);
        how[at + 2] = Math.sin(meal.turn);
      }
      const left = feast.swallowed();
      if (left) {
        feasting.flareTint = left;
        flares.strike(time, 2.6);
      }
      const pick = feed?.current ? strandsOf(feed.current) : null;
      if (pick) feasting.pick = pick;
      feasting.picked +=
        ((pick ? 1 : 0) - feasting.picked) * (1 - Math.exp(-dt * 4));
      return feasting;
    };

    // ---------- WebGL path ----------
    // The shader compiles off the main thread (createGlAsync); everything
    // below runs unchanged once it is ready.
    // Anything with a graphics chip draws the real one, small phones and data
    // saver included: it costs little now (bend.ts) and downloads 90 KB.
    const chip = () => contextFor(canvas, HERO_POWER);
    let tier = flat || glFailed.current ? null : rayTier(chip);
    if (tier === "small" || tier === "save-data") {
      const context = chip();
      if (context) noteRenderer(context);
      if (!context || isSoftwareRenderer()) tier = "software";
    }
    if (tier === "software") {
      // The canvas has given its context away: the 2D hole needs a new one.
      glFailed.current = true;
      setFlat(true);
      return undefined;
    }
    if (tier) {
      canvas.dataset.mode = animate() ? "webgl" : "still";
      if (tier === "small") sharpest = SMALL_SHARPEST;
      // What it is made of. Without the pictures (a dropped connection) it is
      // a dark hole in a bent sky, never a broken one.
      const paint = async () => {
        const [gas, things] = await Promise.all(
          [GAS, ...(ate ? [THINGS] : [])].map((src) =>
            loadImage(src, "auto").catch(() => null),
          ),
        );
        return (state: GlState | null) => {
          if (!state) return;
          if (gas) uploadPaint(state, "gas", gas);
          if (things) uploadPaint(state, "things", things);
        };
      };
      let gl: GlState | null = null;
      let lost = false;
      let teardown: (() => void) | null = null;
      let lostTimer = 0;
      const begin = () => {
        const control = createResolutionControl({
          start: 1,
          floor: MIN_SCALE / ratio(),
        });
        // Its pace: 60 a second, then a fast screen's own once proven.
        let fast = false;
        let proven = 0;
        // A phone never chases 120 fps: it overheats, throttles, and lags.
        // Stay at a steady 60; only a plugged-in screen gets the fast pace.
        const pace = () => (coarse ? STEADY_FPS : fast ? FAST_FPS : STEADY_FPS);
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
            // The mark stands back where the hole has colours of its own.
            backdrop.kind === "mark" ? (ate ? 0.34 : 0.5) : 0.95,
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
            const target = 1000 / pace();
            if (proven >= 0 && gapMs < 150) {
              const late = gapMs > target * 1.6;
              proven = late ? proven - gapMs * 6 : proven + gapMs;
              if (!fast && proven > PROVE_MS) {
                fast = true;
                proven = 0;
              } else if (fast) {
                proven = Math.min(proven, 1_500);
                if (proven < 0) fast = false;
              } else proven = Math.max(0, proven);
            }
            // Judged against 60 even then: pace goes before sharpness only
            // where it was a bonus.
            const decision = control.observe(gapMs, 1000 / STEADY_FPS);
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
            ate: eat(dt),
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
          fps: pace,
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
          if (away > Math.min(box.width, box.height) * placement.size * 0.55)
            return;
          if (feast)
            feast.throwIn(
              time,
              Math.atan2(
                box.top + cy * box.height - event.clientY,
                event.clientX - box.left - cx * box.width,
              ),
            );
          else flares.strike(time);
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
          void Promise.all([createGlAsync(canvas), paint()]).then(
            ([restored, painted]) => {
              if (disposed) return disposeGl(restored);
              painted(restored);
              lost = false;
              gl = restored;
              if (gl) {
                window.clearTimeout(lostTimer);
                sizeGl();
                void repaint();
              }
            },
          );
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
      void Promise.all([createGlAsync(canvas), paint()]).then(
        ([ready, painted]) => {
          if (disposed) return disposeGl(ready);
          if (!ready) {
            // No working WebGL after all: the 2D hole, on a fresh canvas. For
            // good, unless the context was only lost on the way.
            glFailed.current =
              contextFor(canvas, HERO_POWER)?.isContextLost() !== true;
            setFlat(true);
            return;
          }
          painted(ready);
          gl = ready;
          begin();
        },
      );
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
      ate ? Object.values(book.prints).flat() : undefined,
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
  }, [backdropKey, tint, pointer, flat, ate]);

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
        className={`horizon-first ${ate ? "horizon-first--ate " : ""}${className}`}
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
