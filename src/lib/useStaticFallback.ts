import { useSyncExternalStore } from "react";
import { getDeviceTier, subscribeDeviceTier } from "./deviceTier";
import { prefersReducedMotion } from "./motion";

function getSnapshot(): boolean {
  return getDeviceTier() === "low" || prefersReducedMotion();
}

/**
 * Build-time prerendering has no device to measure, so it renders the cheap
 * poster. React uses this same value for hydration and then re-reads the real
 * capability, which keeps the hydrated markup identical to the server HTML.
 */
const getServerSnapshot = () => true;

/**
 * Whether a WebGL scene should be replaced by its static poster.
 *
 * `useSyncExternalStore` is the documented way to read an external, changing
 * browser value during render: it subscribes on mount, tears down on unmount,
 * and never touches `window` while rendering.
 */
export function useStaticFallback(): boolean {
  return useSyncExternalStore(
    subscribeDeviceTier,
    getSnapshot,
    getServerSnapshot,
  );
}
