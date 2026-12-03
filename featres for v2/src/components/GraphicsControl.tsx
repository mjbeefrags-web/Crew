import { useSyncExternalStore } from "react";
import {
  getGraphicsState,
  setGraphicsQuality,
  subscribeGraphics,
  type GraphicsQuality,
  type GraphicsReason,
} from "../lib/graphicsBudget";

const OPTIONS: Array<{ value: GraphicsQuality; label: string }> = [
  { value: "full", label: "Full" },
  { value: "balanced", label: "Balanced" },
  { value: "still", label: "Still" },
];

const REASON_COPY: Record<GraphicsReason, string> = {
  default: "Balanced is the default: the full look, a cooler laptop.",
  preference: "Your choice is remembered on this device.",
  device: "Reduced for this device's graphics capability.",
  "reduced-motion": "Following your system's reduced-motion setting.",
  performance: "Reduced automatically because frames were dropping.",
};

/**
 * A real, visible escape hatch. If the animation ever costs too much, the
 * visitor (or the client showing the site on a client laptop) can stop it
 * without losing the storefront: "Still" keeps every product, price and
 * checkout, and simply presents the artwork as a static plate.
 */
export function GraphicsControl() {
  const state = useSyncExternalStore(
    subscribeGraphics,
    getGraphicsState,
    getGraphicsState,
  );

  return (
    <div className="graphics-control">
      <span>Graphics</span>
      <div role="radiogroup" aria-label="Graphics quality">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={state.preference === option.value}
            onClick={() => setGraphicsQuality(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <small>
        {REASON_COPY[state.reason]} Running at{" "}
        <strong>{state.effective}</strong>.
      </small>
    </div>
  );
}
