import { useEffect, useRef } from "react";

/**
 * Earth with the Moon going round it, for the contact page: the place a
 * message comes from and goes back to.
 *
 * Pure CSS 3D, no WebGL: the Moon travels a tilted orbit and really passes
 * behind the Earth (preserve-3d sorts it), while staying turned towards the
 * viewer. One light, top left, falls on both bodies. The starfield is drawn
 * from a fixed seed, so the prerendered page and the hydrated one match.
 *
 * Decorative only (aria-hidden): the page's words carry everything. Reduced
 * motion and the "still" graphics budget (graphics.css) park the Moon at a
 * resting point; fine pointers tilt the system a few degrees toward the
 * cursor, eased by a CSS transition so it is always interruptible.
 */

type Star = { x: number; y: number; r: number; o: number; twinkle?: number };

function seeded(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let n = Math.imul(t ^ (t >>> 15), 1 | t);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const STARS: readonly Star[] = (() => {
  const random = seeded(20261208);
  return Array.from({ length: 110 }, (_, index) => {
    const bright = random() > 0.9;
    return {
      x: Math.round(random() * 1000),
      y: Math.round(random() * 640),
      r: bright ? 1.6 + random() * 0.8 : 0.5 + random() * 0.8,
      o: bright ? 0.9 : 0.25 + random() * 0.5,
      twinkle: index % 9 === 0 ? Math.round(random() * 4000) : undefined,
    };
  });
})();

export function EarthMoon({ className = "" }: { className?: string }) {
  const scene = useRef<HTMLDivElement | null>(null);

  // Pointer tilt: fine pointers only, never under reduced motion.
  useEffect(() => {
    const element = scene.current;
    const host = element?.parentElement;
    if (!element || !host) return undefined;
    const fine = window.matchMedia?.(
      "(hover: hover) and (pointer: fine)",
    ).matches;
    const reduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!fine || reduced) return undefined;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = host.getBoundingClientRect();
        const x = ((event.clientX - box.left) / box.width) * 2 - 1;
        const y = ((event.clientY - box.top) / box.height) * 2 - 1;
        element.style.setProperty("--tx", x.toFixed(3));
        element.style.setProperty("--ty", y.toFixed(3));
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      element.style.setProperty("--tx", "0");
      element.style.setProperty("--ty", "0");
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div
      ref={scene}
      className={`orbit-scene ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        className="orbit-stars"
        viewBox="0 0 1000 640"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        {STARS.map((star, index) => (
          <circle
            key={index}
            cx={star.x}
            cy={star.y}
            r={star.r}
            opacity={star.o}
            className={star.twinkle === undefined ? undefined : "orbit-twinkle"}
            style={
              star.twinkle === undefined
                ? undefined
                : { animationDelay: `${star.twinkle}ms` }
            }
          />
        ))}
      </svg>
      <div className="orbit-stage">
        <div className="orbit-system">
          <div className="orbit-earth">
            <img
              src="/images/brand/cosmos/planet-earth.png"
              alt=""
              width={256}
              height={256}
              decoding="async"
            />
          </div>
          <div className="orbit-path">
            <div className="orbit-arm">
              <div className="orbit-moon">
                <div className="orbit-moon-face">
                  <img
                    src="/images/brand/cosmos/moon.png"
                    alt=""
                    width={256}
                    height={256}
                    decoding="async"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
