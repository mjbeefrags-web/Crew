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
  // Only truly low-end devices get stills: 2 GB RAM or 2 cores. Everything
  // else gets the live WebGL black hole at full quality, with the shader
  // stepping its own resolution down if frames run late.
  if (
    coarse &&
    nav.deviceMemory !== undefined &&
    (nav.deviceMemory <= 2 || (nav.hardwareConcurrency || 8) <= 2)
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
