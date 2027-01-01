import { isSoftwareRenderer, noteRenderer } from "../../lib/deviceTier";

/**
 * Whether this device can run the ray-traced black holes, and if not, why.
 * Shared by the hero (Horizon.tsx) and the flight (Voyage.tsx), so a phone
 * gets the same experience in both places.
 *
 *  - "live": hardware WebGL; run the ray tracer, with dynamic resolution
 *    and a runtime fall back if it still can't keep up.
 *  - "software": WebGL drawn on the CPU (~1 fps for these shaders).
 *  - "small": a phone that reports little memory or few cores. Only
 *    Chromium reports memory, and only there is the core count real:
 *    Safari on iOS always says 2 cores, whatever the iPhone.
 *  - "save-data": the visitor asked the browser to save data.
 */
export type RayTier = "live" | "software" | "small" | "save-data";

export function rayTier(
  /** The context the scene will draw with, when there is one to ask. */
  context?: () => WebGLRenderingContext | null,
): RayTier {
  if (typeof window === "undefined") return "software";
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (
    coarse &&
    nav.deviceMemory !== undefined &&
    (nav.deviceMemory <= 3 || (nav.hardwareConcurrency || 8) <= 4)
  )
    return "small";
  if (nav.connection?.saveData === true) return "save-data";
  // Asked last: it needs a WebGL context, which small phones and data saver
  // never have to open.
  if (context) {
    const gl = context();
    if (!gl) return "software";
    noteRenderer(gl);
  }
  return isSoftwareRenderer() ? "software" : "live";
}

/**
 * True on devices that need the lighter ray tracer: phones that report little
 * memory or few cores, and older laptops. They still get the live black hole,
 * never a picture, but with shorter rays and a smaller drawing buffer.
 */
export function isWeakDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) return true;
  // Safari on iOS always reports 2 cores, however fast the phone is; other
  // browsers report the real count.
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent ?? "");
  return !ios && (nav.hardwareConcurrency || 8) <= 4;
}

/**
 * The flight's own question. Hardware WebGL gets the live view even on a small
 * phone (with the lighter shader); only no WebGL, a CPU renderer or data saver
 * get the rendered stills.
 */
export function voyageTier(
  context: () => WebGLRenderingContext | null,
): RayTier {
  const tier = rayTier();
  if (tier === "software" || tier === "save-data") return tier;
  const gl = context();
  if (!gl) return "software";
  noteRenderer(gl);
  return isSoftwareRenderer() ? "software" : tier;
}
