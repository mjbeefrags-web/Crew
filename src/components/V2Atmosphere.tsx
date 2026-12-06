import { useEffect, useRef } from "react";
import { SacredSigil } from "./SacredSigil";
import { V2SolarSystem, type SystemVariant } from "./V2SolarSystem";

/**
 * The living layer behind every v2 page.
 *
 * One fixed, pointer-transparent atmosphere: a different solar system per
 * page, a slow starfield, sacred geometry and an eye that follows the cursor
 * (or looks around on its own when there is no cursor). It only writes two CSS
 * custom properties on scroll/pointer, inside a single animation frame, and
 * every visual change is a transform or an opacity. No React state per frame.
 *
 * Reduced-motion visitors get the still composition: same art, no drift.
 */
export function V2Atmosphere({
  variant = "commerce",
}: {
  variant?: SystemVariant;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
        false) ||
      document.documentElement.dataset.graphics === "still"
    ) {
      return undefined;
    }

    let frame = 0;
    let scrollY = window.scrollY;
    let pointerX = 0;
    let pointerY = 0;
    let hasPointer = false;

    const paint = () => {
      frame = 0;
      el.style.setProperty(
        "--atmo-shift",
        `${Math.min(scrollY * 0.055, 140).toFixed(1)}px`,
      );
      el.style.setProperty(
        "--atmo-turn",
        `${Math.min(scrollY * 0.012, 32).toFixed(2)}deg`,
      );
      el.style.setProperty("--eye-x", `${pointerX.toFixed(1)}px`);
      el.style.setProperty("--eye-y", `${pointerY.toFixed(1)}px`);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(paint);
    };

    const onScroll = () => {
      scrollY = window.scrollY;
      schedule();
    };

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      hasPointer = true;
      pointerX = Math.max(-14, Math.min(14, event.clientX / 90 - 8));
      pointerY = Math.max(-10, Math.min(10, event.clientY / 90 - 5));
      schedule();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });

    // A small idle look-around keeps the eye alive on touch screens.
    const idle = window.setInterval(() => {
      if (hasPointer) return;
      pointerX = Math.sin(Date.now() / 3400) * 10;
      pointerY = Math.cos(Date.now() / 5100) * 6;
      paint();
    }, 1800);

    paint();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      window.clearInterval(idle);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`v2-atmo v2-atmo--${variant}`}
      aria-hidden="true"
      data-system={variant}
    >
      <div className="v2-atmo-stars" />
      <div className="v2-atmo-nebula" />
      <div className="v2-atmo-system">
        <V2SolarSystem variant={variant} />
      </div>
      <div className="v2-atmo-geometry">
        <SacredSigil variant="iris" />
      </div>
      <div className="v2-atmo-eye">
        <i className="v2-atmo-iris" />
        <i className="v2-atmo-pupil" />
      </div>
      <div className="v2-atmo-veil" />
    </div>
  );
}
