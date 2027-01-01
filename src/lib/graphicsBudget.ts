/**
 * One rendering budget for the whole storefront.
 *
 * The site used to let every surface pick its own frame rate and pixel ratio:
 * the psychedelic field drew a full-screen fragment shader, the header ornament
 * ran its own 2D loop, and assorted full-screen CSS blur layers composited on
 * top. On a laptop that adds up to a saturated GPU, a hot chassis and a fan
 * that never stops — even while the visitor is reading a product page.
 *
 * This module is the single place that decides how much work the GPU may do:
 *
 *  - every scene asks for a `SceneBudget` instead of hard-coding numbers;
 *  - decorative 3D/2D runs at a low frame rate and a sub-1 pixel ratio, which
 *    is invisible behind soft gradients but removes most of the fragment work;
 *  - a machine that still cannot keep up is downgraded automatically, and
 *    recovers only when it has headroom again;
 *  - the visitor can always choose "Still" (no animation at all), and the
 *    choice is remembered.
 *
 * Everything is exposed as `data-graphics` / `data-graphics-preference` on
 * <html> so the stylesheet can apply the same budget to CSS effects.
 */

import { getDeviceTier, subscribeDeviceTier } from "./deviceTier";
import { onReducedMotionChange, prefersReducedMotion } from "./motion";

export type GraphicsQuality = "still" | "balanced" | "full";
export type SceneKind = "ambient" | "viewer" | "hole";
export type GraphicsReason =
  "default" | "preference" | "device" | "reduced-motion" | "performance";

export type SceneBudget = {
  /** Frames per second the scene may draw. 0 = draw one frame, then stop. */
  fps: number;
  /** Ceiling for the WebGL drawing-buffer ratio (1 = CSS pixels). */
  maxPixelRatio: number;
  animate: boolean;
};

export type GraphicsState = {
  /** What the visitor asked for (or the shipped default). */
  preference: GraphicsQuality;
  /** What is actually running after device + measured performance. */
  effective: GraphicsQuality;
  reason: GraphicsReason;
};

export const GRAPHICS_STORAGE_KEY = "crewww:graphics";

const RANK: Record<GraphicsQuality, number> = {
  still: 0,
  balanced: 1,
  full: 2,
};

/**
 * Deliberately conservative ceilings.
 *
 * Ambient surfaces are soft gradients behind text, so rendering them at 0.75x
 * and ~20 fps is indistinguishable from full resolution — while cutting the
 * shaded pixels by roughly two thirds and the frame count by a third. The
 * product viewer is interactive, so it keeps a higher budget.
 */
const SCENE_BUDGETS: Record<SceneKind, Record<GraphicsQuality, SceneBudget>> = {
  ambient: {
    full: { fps: 30, maxPixelRatio: 1.25, animate: true },
    balanced: { fps: 20, maxPixelRatio: 0.75, animate: true },
    still: { fps: 0, maxPixelRatio: 1, animate: false },
  },
  viewer: {
    full: { fps: 60, maxPixelRatio: 1.75, animate: true },
    // The home black hole's resting spin: smooth enough to read as turning.
    balanced: { fps: 45, maxPixelRatio: 1, animate: true },
    still: { fps: 0, maxPixelRatio: 1, animate: false },
  },
  // The black holes: cheap to draw since their light is worked out once
  // (horizon/bend.ts), and what people come to look at. Up to a fast screen's
  // own pace; Horizon.tsx says when.
  hole: {
    full: { fps: 120, maxPixelRatio: 2, animate: true },
    balanced: { fps: 120, maxPixelRatio: 2, animate: true },
    still: { fps: 0, maxPixelRatio: 2, animate: false },
  },
};

/** How long sustained slowness must last before we give up quality. */
const SLOW_WINDOW_MS = 1_400;
/** How long steady headroom must last before we try quality again. */
const RECOVER_WINDOW_MS = 9_000;
/** A gap this long is a hidden tab or a navigation, not a slow frame. */
const GAP_MS = 250;

let preference: GraphicsQuality | null = null;
let adaptCeiling: GraphicsQuality = "full";
let state: GraphicsState | null = null;
let initialized = false;
let slowFor = 0;
let fastFor = 0;
const listeners = new Set<() => void>();

function lower(a: GraphicsQuality, b: GraphicsQuality): GraphicsQuality {
  return RANK[a] <= RANK[b] ? a : b;
}

function deviceCeiling(): GraphicsQuality {
  const tier = getDeviceTier();
  if (tier === "low") return "balanced";
  if (tier === "mid") return "balanced";
  return "full";
}

function readStoredPreference(): GraphicsQuality | null {
  try {
    const raw = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (raw === "still" || raw === "balanced" || raw === "full") return raw;
  } catch {
    /* storage can be blocked (private mode, embedded webview) */
  }
  return null;
}

function persistPreference(value: GraphicsQuality): void {
  try {
    window.localStorage.setItem(GRAPHICS_STORAGE_KEY, value);
  } catch {
    /* best effort only */
  }
}

function defaultPreference(): GraphicsQuality {
  if (prefersReducedMotion()) return "still";
  return "balanced";
}

function resolve(): GraphicsState {
  const wanted = preference ?? defaultPreference();
  let effective: GraphicsQuality = wanted;
  let reason: GraphicsReason = preference ? "preference" : "default";

  const device = deviceCeiling();
  if (RANK[device] < RANK[effective]) {
    effective = device;
    reason = "device";
  }

  if (prefersReducedMotion()) {
    effective = "still";
    reason = "reduced-motion";
  } else if (RANK[adaptCeiling] < RANK[effective]) {
    effective = adaptCeiling;
    reason = "performance";
  }

  return { preference: wanted, effective, reason };
}

function apply(force = false): void {
  const next = resolve();
  const previous = state;
  if (
    !force &&
    previous &&
    previous.preference === next.preference &&
    previous.effective === next.effective &&
    previous.reason === next.reason
  ) {
    return;
  }
  state = next;
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.graphics = next.effective;
    root.dataset.graphicsPreference = next.preference;
  }
  listeners.forEach((listener) => listener());
}

/**
 * Establish the budget once, before the app renders. Safe to call more than
 * once: later calls are no-ops that return the current state.
 */
export function initGraphicsBudget(): GraphicsState {
  if (typeof window === "undefined") {
    state = { preference: "balanced", effective: "still", reason: "device" };
    return state;
  }
  if (!initialized) {
    initialized = true;
    preference = readStoredPreference();
    apply(true);
    subscribeDeviceTier(() => apply());
    onReducedMotionChange(() => {
      // A change in the OS preference resets measured degradation: the new
      // mode is cheap or free, so old evidence of slowness is stale.
      adaptCeiling = "full";
      slowFor = 0;
      fastFor = 0;
      apply();
    });
  } else {
    apply();
  }
  return getGraphicsState();
}

export function getGraphicsState(): GraphicsState {
  if (!state) apply(true);
  return state as GraphicsState;
}

export function getSceneBudget(kind: SceneKind = "ambient"): SceneBudget {
  return SCENE_BUDGETS[kind][getGraphicsState().effective];
}

/** Change the visitor's preference. Performance adaptation is reset. */
export function setGraphicsQuality(quality: GraphicsQuality): void {
  preference = quality;
  adaptCeiling = "full";
  slowFor = 0;
  fastFor = 0;
  if (typeof window !== "undefined") persistPreference(quality);
  apply(true);
}

/** How many full-screen surfaces are over the page. */
let covers = 0;
/**
 * Something covers the whole page (a world, the guide). Scenes under it stop
 * drawing until it is gone; what is inside it carries on. Returns the way back.
 */
export function coverPage(): () => void {
  covers += 1;
  listeners.forEach((listener) => listener());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    covers -= 1;
    listeners.forEach((listener) => listener());
  };
}
/** Whether this scene is under one of those. */
export const isCovered = (element?: Element | null): boolean =>
  covers > 0 && !element?.closest("[role=dialog]");

export function subscribeGraphics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function stepDown(): void {
  const current = getGraphicsState().effective;
  const next: GraphicsQuality = current === "full" ? "balanced" : "still";
  if (RANK[next] >= RANK[current]) return;
  adaptCeiling = next;
  slowFor = 0;
  fastFor = 0;
  apply();
}

function stepUp(): void {
  const current = getGraphicsState().effective;
  if (RANK[current] >= RANK.full) return;
  const next: GraphicsQuality = current === "still" ? "balanced" : "full";
  // Never exceed what the visitor asked for, and never exceed the device.
  const wanted = preference ?? defaultPreference();
  if (RANK[next] > RANK[lower(wanted, deviceCeiling())]) {
    fastFor = 0;
    return;
  }
  adaptCeiling = next;
  fastFor = 0;
  apply();
}

/**
 * Feed the monitor one rendered-frame interval.
 *
 * `expectedMs` is the budget's own frame time (1000 / fps), so slowness means
 * "the browser could not even deliver our capped frame rate", which is the
 * reliable signal of GPU contention. Off-screen and hidden-tab gaps are
 * discarded instead of counting as drops.
 */
export function recordFrameInterval(
  actualMs: number,
  expectedMs: number,
): void {
  if (!Number.isFinite(actualMs) || !Number.isFinite(expectedMs)) return;
  if (expectedMs <= 0 || actualMs <= 0) return;
  if (actualMs > GAP_MS) {
    slowFor = 0;
    fastFor = 0;
    return;
  }
  if (actualMs > expectedMs * 2) {
    slowFor += actualMs;
    fastFor = 0;
  } else if (actualMs < expectedMs * 1.3) {
    fastFor += actualMs;
    slowFor = Math.max(0, slowFor - actualMs * 0.5);
  } else {
    // Between the two thresholds: neither evidence nor a recovery signal.
    return;
  }

  if (slowFor >= SLOW_WINDOW_MS) {
    stepDown();
    return;
  }
  if (fastFor >= RECOVER_WINDOW_MS) stepUp();
}

/**
 * A budgeted, visibility-aware loop for 2D canvases and other painted
 * decoration. Stops while off-screen or hidden, draws exactly once when motion
 * is off, and follows the shared budget as it changes.
 */
export function startAmbientLoop(
  draw: (timeMs: number) => void,
  options: {
    /** Or a function, for a pace that changes as it runs. */
    fps?: number | (() => number);
    element?: Element | null;
    scene?: SceneKind;
  } = {},
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const scene = options.scene ?? "ambient";
  let frame = 0;
  let last = 0;
  let previous = 0;
  let since = 0;
  let refreshMs = 1000 / 60;
  let onscreen = true;
  let stopped = false;

  const drawOnce = () => {
    if (stopped) return;
    draw(performance.now());
  };

  const loop = (now: number) => {
    if (stopped) return;
    frame = window.requestAnimationFrame(loop);
    const budget = getSceneBudget(scene);
    if (!budget.animate) return;
    const asked =
      typeof options.fps === "function" ? options.fps() : options.fps;
    const fps = Math.max(1, Math.min(asked ?? budget.fps, budget.fps));
    // Pace in whole display refreshes so frames are evenly spaced: comparing
    // against 1000 / fps directly let jittery timestamps skip a refresh at
    // random, and 45 fps on a 60 Hz screen alternates 16 and 33 ms gaps.
    const gap = now - previous;
    previous = now;
    if (gap > 0 && gap < 50) refreshMs = refreshMs * 0.95 + gap * 0.05;
    const every = Math.max(1, Math.round(1000 / fps / refreshMs));
    if (last && ++since < every) return;
    since = 0;
    last = now;
    draw(now);
  };

  const stopLoop = () => {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  };

  const sync = () => {
    const budget = getSceneBudget(scene);
    if (
      stopped ||
      !onscreen ||
      document.hidden ||
      !budget.animate ||
      isCovered(options.element)
    ) {
      stopLoop();
      // One frame so the surface is never blank, even in "still" mode.
      if (!stopped) drawOnce();
      return;
    }
    if (!frame) {
      last = 0;
      frame = window.requestAnimationFrame(loop);
    }
  };

  const observer =
    typeof IntersectionObserver !== "undefined" && options.element
      ? new IntersectionObserver(
          (entries) => {
            onscreen = entries.some((entry) => entry.isIntersecting);
            sync();
          },
          { rootMargin: "100px" },
        )
      : null;
  if (observer && options.element) observer.observe(options.element);

  const onVisibility = () => sync();
  document.addEventListener("visibilitychange", onVisibility);
  const unsubscribe = subscribeGraphics(sync);

  sync();

  return () => {
    stopped = true;
    stopLoop();
    observer?.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    unsubscribe();
  };
}

/** Test-only reset. */
export function resetGraphicsBudgetForTests(): void {
  preference = null;
  adaptCeiling = "full";
  state = null;
  initialized = false;
  slowFor = 0;
  fastFor = 0;
  listeners.clear();
  try {
    window.localStorage.removeItem(GRAPHICS_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
