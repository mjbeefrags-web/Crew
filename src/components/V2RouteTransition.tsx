import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { V2Loading } from "./V2World";
import { prefersReducedMotion } from "../lib/motion";

/**
 * v2 loading screen between pages.
 *
 * Reuses `V2Loading` (sacred sigil + bar). Shown on every v2 navigation; the
 * first render isn't gated. Reduced-motion skips it. Decorative (`aria-hidden`
 * on the overlay); route announcements remain the router's job. No faked
 * progress — it's a fixed short transition, not a real network progress bar.
 */
export function V2RouteTransition() {
  const location = useLocation();
  const first = useRef(true);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    if (prefersReducedMotion()) return undefined;
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), 430);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  if (!active) return null;
  return (
    <div className="v2-route-transition" aria-hidden="true">
      <V2Loading label="CREWWW" />
    </div>
  );
}
