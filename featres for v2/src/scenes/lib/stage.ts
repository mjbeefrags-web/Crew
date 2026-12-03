import {
  ACESFilmicToneMapping,
  Camera,
  SRGBColorSpace,
  Scene,
  WebGLRenderer,
} from "three";
import type { ToneMapping } from "three";
import { onReducedMotionChange, prefersReducedMotion } from "../../lib/motion";
import {
  getSceneBudget,
  recordFrameInterval,
  subscribeGraphics,
  type SceneKind,
} from "../../lib/graphicsBudget";

export type StageOptions = {
  scene: Scene;
  camera: Camera;
  maxPixelRatio?: number;
  fps?: number;
  alpha?: boolean;
  antialias?: boolean;
  toneMapping?: ToneMapping;
  visibilityTarget?: HTMLElement;
  /** Geometries, materials and textures owned by the scene. */
  disposables?: Set<{ dispose(): void }>;
  onFrame?: (delta: number, elapsed: number) => void;
  onResize?: (width: number, height: number) => void;
  /**
   * Which shared budget applies. "ambient" decoration is capped hard;
   * "viewer" is the product stage a visitor deliberately interacts with.
   */
  budget?: SceneKind;
};

export type Stage = {
  renderer: WebGLRenderer;
  requestRender: () => void;
  setMotionEnabled: (enabled: boolean) => void;
  resize: () => void;
  dispose: () => void;
};

/**
 * Small shared runtime for the site's direct-Three.js scenes.
 *
 * The original scenes rendered only on user input. This adds a budgeted,
 * visibility-aware loop so the world can breathe without draining a phone
 * battery. Rendering still collapses to on-demand when motion is reduced.
 */
export function createStage(
  canvas: HTMLCanvasElement,
  options: StageOptions,
): Stage | null {
  if (!window.WebGLRenderingContext && !window.WebGL2RenderingContext)
    return null;

  let renderer: WebGLRenderer;
  performance.mark?.("crewww-webgl-init-start");
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: options.alpha ?? false,
      antialias: options.antialias ?? true,
      powerPreference: "low-power",
    });
  } catch {
    return null;
  }
  performance.mark?.("crewww-webgl-init-end");
  performance.measure?.(
    "crewww-webgl-init",
    "crewww-webgl-init-start",
    "crewww-webgl-init-end",
  );

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = options.toneMapping ?? ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // A scene's own numbers are ceilings, never floors: the shared budget has
  // the final word, so no single surface can escape the site-wide cap. A
  // decorative shader therefore runs below CSS resolution on a HiDPI screen,
  // which is invisible behind soft gradients but removes most fragment work.
  const sceneKind: SceneKind = options.budget ?? "ambient";
  const requestedRatio = options.maxPixelRatio ?? 1.5;
  const ratioCeiling =
    window.innerWidth < 640 ? Math.min(requestedRatio, 1) : requestedRatio;
  let budget = getSceneBudget(sceneKind);
  const targetRatio = () =>
    Math.max(
      0.5,
      Math.min(
        window.devicePixelRatio || 1,
        ratioCeiling,
        budget.maxPixelRatio,
      ),
    );
  renderer.setPixelRatio(targetRatio());

  let motionEnabled = !prefersReducedMotion() && budget.animate;
  let onscreen = true;
  let offscreenTimer = 0;
  let contextLost = false;
  let disposed = false;
  let needsRender = true;
  let lastWidth = 0;
  let lastHeight = 0;
  let frameId = 0;
  let lastFrame = 0;
  let lastRenderedAt = 0;
  let elapsed = 0;
  let minFrameTime = budget.fps > 0 ? 1000 / budget.fps : 0;

  const render = (delta: number) => {
    options.onFrame?.(delta, elapsed);
    renderer.render(options.scene, options.camera);
  };

  const loop = (now: number) => {
    if (disposed || contextLost) return;
    frameId = window.requestAnimationFrame(loop);
    // Some overlays mount at 1x1 and are resized by a later layout pass that
    // ResizeObserver misses. Keep the drawing buffer in sync with the element.
    if (
      Math.abs(canvas.clientWidth - lastWidth) > 1 ||
      Math.abs(canvas.clientHeight - lastHeight) > 1
    )
      resize();
    if (minFrameTime > 0 && now - lastFrame < minFrameTime) return;
    const delta =
      lastFrame === 0 ? 1 / 60 : Math.min((now - lastFrame) / 1000, 0.05);
    // Report the real interval between presented frames. If the browser cannot
    // even deliver our capped rate, the shared budget steps quality down.
    if (lastRenderedAt > 0 && minFrameTime > 0)
      recordFrameInterval(now - lastRenderedAt, minFrameTime);
    lastRenderedAt = now;
    lastFrame = now;
    elapsed += delta;
    if (motionEnabled || needsRender) {
      needsRender = false;
      render(delta);
    }
  };

  const requestRender = () => {
    needsRender = true;
  };

  const resize = () => {
    if (disposed) return;
    const width = Math.max(
      1,
      canvas.clientWidth || canvas.getBoundingClientRect().width,
    );
    const height = Math.max(
      1,
      canvas.clientHeight || canvas.getBoundingClientRect().height,
    );
    const ratio = renderer.getPixelRatio();
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    renderer.setSize(width, height, false);
    lastWidth = width;
    lastHeight = height;
    options.onResize?.(width, height);
    needsRender = true;
  };

  const updateVisibility = () => {
    const active = onscreen && !document.hidden && budget.animate && !disposed;
    if (!active) {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      lastFrame = 0;
      return;
    }
    if (!frameId) {
      lastFrame = 0;
      frameId = window.requestAnimationFrame(loop);
    }
  };

  // Keep rendering briefly after the canvas leaves the viewport (smoother
  // scroll), then stop the rAF loop until it comes back or the tab is shown.
  const onIntersection = (entries: IntersectionObserverEntry[]) => {
    onscreen = entries.some((entry) => entry.isIntersecting);
    window.clearTimeout(offscreenTimer);
    if (onscreen) updateVisibility();
    else offscreenTimer = window.setTimeout(updateVisibility, 2000);
  };

  const onMotionChange = () => {
    budget = getSceneBudget(sceneKind);
    motionEnabled = !prefersReducedMotion() && budget.animate;
    needsRender = true;
    updateVisibility();
  };
  const onVisibilityChange = () => updateVisibility();
  const onContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    window.cancelAnimationFrame(frameId);
    frameId = 0;
  };
  const onContextRestored = () => {
    contextLost = false;
    applyBudget();
  };

  // The budget can change while a scene is running (the visitor picks a
  // quality, or the monitor downgrades it). Apply it in place: no remount, no
  // context loss, no flash.
  const applyBudget = () => {
    if (disposed) return;
    budget = getSceneBudget(sceneKind);
    minFrameTime = budget.fps > 0 ? 1000 / budget.fps : 0;
    const ratio = targetRatio();
    if (Math.abs(ratio - renderer.getPixelRatio()) > 0.01) {
      renderer.setPixelRatio(ratio);
      resize();
    }
    motionEnabled = !prefersReducedMotion() && budget.animate;
    needsRender = true;
    if (budget.animate) updateVisibility();
    else {
      // "Still": present one frame and stop the loop entirely.
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      if (!contextLost) render(1 / 60);
    }
  };

  let observer: ResizeObserver | null = null;
  let intersection: IntersectionObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
  }
  if (typeof IntersectionObserver !== "undefined" && options.visibilityTarget) {
    intersection = new IntersectionObserver(onIntersection, {
      rootMargin: "120px",
    });
    intersection.observe(options.visibilityTarget);
  }
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibilityChange);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  const stopMotionWatch = onReducedMotionChange(onMotionChange);
  const stopGraphicsWatch = subscribeGraphics(applyBudget);

  resize();
  updateVisibility();

  return {
    renderer,
    requestRender,
    setMotionEnabled: (enabled: boolean) => {
      motionEnabled = enabled;
      needsRender = true;
    },
    resize,
    dispose: () => {
      disposed = true;
      window.clearTimeout(offscreenTimer);
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      stopMotionWatch();
      stopGraphicsWatch();
      observer?.disconnect();
      intersection?.disconnect();
      options.disposables?.forEach((item) => item.dispose());
      renderer.dispose();
    },
  };
}
