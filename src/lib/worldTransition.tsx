import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SacredSigil } from "../components/SacredSigil";

/**
 * The iris-rush used when the shop eye opens the room. Every doorway into a
 * new world shares it: one signal to draw the iris, one navigation behind it.
 */
export const WORLD_TRANSITION_EVENT = "crewww:world-transition";
// 610 ms: a Fibonacci term, matching --sg-dur-slow.
const DURATION = 610;

import { prefersReducedMotion } from "./motion";

export { prefersReducedMotion };

export function useWorldNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: string) => {
      if (prefersReducedMotion()) {
        navigate(to);
        return;
      }
      window.dispatchEvent(new CustomEvent(WORLD_TRANSITION_EVENT));
      window.setTimeout(() => navigate(to), DURATION);
    },
    [navigate],
  );
}

/**
 * Click handler for item/product links: the same iris rush the room
 * doorway used, now shared by every "open this piece" link. Modified
 * clicks (new tab, etc.) and reduced motion keep plain link behaviour.
 */
export function useWorldLink() {
  const navigate = useNavigate();
  return useCallback(
    (to: string) =>
      (event: {
        button?: number;
        metaKey?: boolean;
        ctrlKey?: boolean;
        shiftKey?: boolean;
        altKey?: boolean;
        preventDefault: () => void;
      }) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          prefersReducedMotion()
        ) {
          return;
        }
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(WORLD_TRANSITION_EVENT));
        window.setTimeout(() => navigate(to), DURATION);
      },
    [navigate],
  );
}

export function WorldTransitionOverlay() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const onEnter = () => setActive(true);
    window.addEventListener(WORLD_TRANSITION_EVENT, onEnter);
    return () => window.removeEventListener(WORLD_TRANSITION_EVENT, onEnter);
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setTimeout(() => setActive(false), DURATION + 144);
    return () => window.clearTimeout(timer);
  }, [active]);
  if (!active) return null;
  return (
    <div className="world-transition" aria-hidden="true">
      {/* The same constructions that frame the curtain, drawn under the iris. */}
      <SacredSigil variant="iris" />
      <span />
    </div>
  );
}
