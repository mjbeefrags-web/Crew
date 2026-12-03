import { useEffect, useRef } from "react";

/**
 * Cheap decorative atmosphere behind the hoodie grid: breathing blur, a sun
 * with orbiting planets, and a ring of eyes that watch the pointer. Everything
 * animates with transform/opacity only, so scrolling stays smooth.
 */
export function CollectionAtmosphere() {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    let x = 0;
    let y = 0;
    const onPointerMove = (event: PointerEvent) => {
      x = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 10;
      y = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 6;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        root.style.setProperty("--look-x", `${x.toFixed(2)}px`);
        root.style.setProperty("--look-y", `${y.toFixed(2)}px`);
        frame = 0;
      });
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="collection-atmosphere" ref={rootRef} aria-hidden="true">
      <i className="atmo-glow atmo-glow--a" />
      <i className="atmo-glow atmo-glow--b" />
      <i className="atmo-glow atmo-glow--c" />
      <div className="atmo-solar">
        <div className="atmo-sun" />
        <div className="atmo-plane atmo-plane--1">
          <div className="atmo-ring atmo-ring--1">
            <b />
          </div>
        </div>
        <div className="atmo-plane atmo-plane--2">
          <div className="atmo-ring atmo-ring--2">
            <b />
          </div>
        </div>
        <div className="atmo-plane atmo-plane--3">
          <div className="atmo-ring atmo-ring--3">
            <b />
          </div>
        </div>
      </div>
      <div className="atmo-eyes">
        {Array.from({ length: 9 }, (_, index) => (
          <span className="atmo-eye" key={index}>
            <b />
          </span>
        ))}
      </div>
    </div>
  );
}
