export type DeviceTier = "low" | "mid" | "high";

type NavigatorWithMemory = Navigator & { deviceMemory?: number };

let cachedTier: DeviceTier | null = null;

function webglRendererName(): string {
  if (typeof document === "undefined") return "";
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ??
      canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return "";
    const name = rendererOf(gl);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return "";
  }
}

function softwareRenderer(name: string): boolean {
  return /(swiftshader|llvmpipe|software|basic render|mali-4|adreno \(tm\) 3|powervr sgx)/.test(
    name,
  );
}

let cachedSoftware: boolean | null = null;

function rendererOf(gl: WebGLRenderingContext): string {
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  return String(
    gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "",
  ).toLowerCase();
}

/**
 * Asks a context that is going to be drawn with anyway, so the answer costs
 * no second one: opening a context can block the page for a quarter of a
 * second on a laptop with two graphics chips.
 */
export function noteRenderer(gl: WebGLRenderingContext): void {
  if (cachedSoftware === null)
    cachedSoftware = softwareRenderer(rendererOf(gl));
}

/**
 * True when WebGL is drawn on the CPU (SwiftShader, llvmpipe, Windows' Basic Render Driver, very old mobile
 * GPUs): no hardware acceleration, a blocklisted driver, a VM or a CI runner.
 * Full-screen ray-traced shaders run at about 1 fps there and starve the page,
 * so callers should take their 2D or CSS path instead.
 */
export function isSoftwareRenderer(): boolean {
  if (cachedSoftware === null)
    cachedSoftware = softwareRenderer(webglRendererName());
  return cachedSoftware;
}

/** Coarse, cached capability signal used to scale back 3D work on weak devices. */
export function getDeviceTier(): DeviceTier {
  if (cachedTier) {
    if (typeof document !== "undefined")
      document.documentElement.dataset.tier = cachedTier;
    return cachedTier;
  }
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    cachedTier = "low";
    return cachedTier;
  }

  const nav = navigator as NavigatorWithMemory;
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  const coarse =
    (window.matchMedia?.("(pointer: coarse)").matches ?? false) ||
    nav.maxTouchPoints > 0;
  const reduced =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  let tier: DeviceTier;
  if (
    reduced ||
    coarse ||
    cores <= 4 ||
    memory <= 4 ||
    window.innerWidth < 640 ||
    // Last: the only question here that has to open a WebGL context, and on
    // a phone the answer is already "low" without it.
    isSoftwareRenderer()
  ) {
    tier = "low";
  } else if (cores <= 6 || memory <= 6) {
    tier = "mid";
  } else {
    tier = "high";
  }
  cachedTier = tier;
  if (typeof document !== "undefined")
    document.documentElement.dataset.tier = tier;
  return tier;
}

export function isLowEnd(): boolean {
  return getDeviceTier() === "low";
}

/** Test-only reset for capability-sensitive assertions. */
export function resetDeviceTierCache(): void {
  cachedTier = null;
  cachedSoftware = null;
}

type TierListener = (tier: DeviceTier) => void;
const listeners = new Set<TierListener>();

/** Observe runtime capability changes (resize, orientation, reduced motion, context loss). */
export function subscribeDeviceTier(listener: TierListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function invalidateDeviceTier(): void {
  const previous = cachedTier;
  cachedTier = null;
  const next = getDeviceTier();
  if (typeof document !== "undefined")
    document.documentElement.dataset.tier = next;
  if (next !== previous) listeners.forEach((listener) => listener(next));
}

if (typeof window !== "undefined") {
  let resizeFrame = 0;
  window.addEventListener(
    "resize",
    () => {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(invalidateDeviceTier);
    },
    { passive: true },
  );
  window.addEventListener("orientationchange", invalidateDeviceTier);
  window.addEventListener("webglcontextlost", invalidateDeviceTier, true);
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  reducedMotion?.addEventListener?.("change", invalidateDeviceTier);
}
