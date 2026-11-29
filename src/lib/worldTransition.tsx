import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

/**
 * The iris-rush used when the shop eye opens the room. Every doorway into a
 * new world shares it: one signal to draw the iris, one navigation behind it.
 */
export const WORLD_TRANSITION_EVENT = "crewww:world-transition";
const DURATION = 720;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

export function useWorldNavigate() {
  const navigate = useNavigate();
  return (to: string) => {
    if (prefersReducedMotion()) {
      navigate(to);
      return;
    }
    window.dispatchEvent(new CustomEvent(WORLD_TRANSITION_EVENT));
    window.setTimeout(() => navigate(to), DURATION);
  };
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
    const timer = window.setTimeout(() => setActive(false), DURATION + 120);
    return () => window.clearTimeout(timer);
  }, [active]);
  if (!active) return null;
  return (
    <div className="world-transition" aria-hidden="true">
      <span />
    </div>
  );
}
