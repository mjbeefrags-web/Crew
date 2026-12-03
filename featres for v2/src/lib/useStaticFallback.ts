import { useSyncExternalStore } from "react";
import { getDeviceTier, subscribeDeviceTier } from "./deviceTier";
import { getSceneBudget, subscribeGraphics } from "./graphicsBudget";
import { onReducedMotionChange, prefersReducedMotion } from "./motion";

function getSnapshot(): boolean {
  // "Still" is the visitor's explicit answer to "please stop heating my
  // machine", so every WebGL scene becomes its poster, not a paused canvas.
  return (
    getDeviceTier() === "low" ||
    prefersReducedMotion() ||
    !getSceneBudget("viewer").animate
  );
}

/**
 * Build-time prerendering has no device to measure, so it renders the cheap
 * poster. React uses this same value for hydration and then re-reads the real
 * capability, which keeps the hydrated markup identical to the server HTML.
 */
const getServerSnapshot = () => true;

function subscribe(listener: () => void): () => void {
  const offTier = subscribeDeviceTier(listener);
  const offGraphics = subscribeGraphics(listener);
  const offMotion = onReducedMotionChange(listener);
  return () => {
    offTier();
    offGraphics();
    offMotion();
  };
}

/**
 * Whether a WebGL scene should be replaced by its static poster.
 *
 * `useSyncExternalStore` is the documented way to read an external, changing
 * browser value during render: it subscribes on mount, tears down on unmount,
 * and never touches `window` while rendering.
 */
export function useStaticFallback(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
