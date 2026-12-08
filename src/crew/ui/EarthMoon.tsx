import { useEffect, useId, useRef } from "react";

/**
 * Earth with the Moon going round it, for the contact page: the place a
 * message comes from and goes back to.
 *
 * Drawn as a cartoon: thick ink outlines, flat colour, cel shading and a
 * shine spot, continents and clouds sliding across a clipped disc so the
 * planet spins. Pure CSS 3D for the orbit, no WebGL: the Moon travels a
 * tilted orbit and really passes behind the Earth (preserve-3d sorts it),
 * while staying turned towards the viewer. One light, top left. The starfield is drawn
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

const INK = "#140d22";

/** Land: one 200-unit-wide tile, drawn twice side by side so it can loop. */
const LAND = [
  "M30 40C45 28 70 30 72 50C74 64 60 70 58 86C56 100 70 112 64 128C58 140 44 136 42 120C40 104 30 96 24 80C18 64 18 50 30 40Z",
  "M110 30C128 22 150 30 148 46C146 58 132 60 134 74C136 90 152 98 148 118C144 140 126 150 116 136C108 124 116 108 108 96C100 84 94 70 98 54C100 42 104 34 110 30Z",
  "M160 120C172 114 186 122 182 134C178 146 162 146 158 136C156 128 156 124 160 120Z",
  "M80 150C90 146 102 150 100 160C98 168 86 170 80 164C76 160 76 154 80 150Z",
];

/** A puffy cloud: dark rims underneath give it an ink outline. */
function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const puffs: [number, number, number][] = [
    [0, 0, 8],
    [10, -5, 10],
    [21, 0, 8],
    [10, 3, 8],
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {puffs.map(([cx, cy, r], i) => (
        <circle key={`o${i}`} cx={cx} cy={cy} r={r + 2.6} fill={INK} />
      ))}
      {puffs.map(([cx, cy, r], i) => (
        <circle key={`f${i}`} cx={cx} cy={cy} r={r} fill="#fff" />
      ))}
    </g>
  );
}

function CartoonEarth() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="toon toon-earth" viewBox="0 0 200 200" focusable="false">
      <defs>
        <clipPath id={`${id}-disc`}>
          <circle cx="100" cy="100" r="96" />
        </clipPath>
        <mask id={`${id}-shade`}>
          <rect width="200" height="200" fill="#fff" />
          <circle cx="86" cy="84" r="98" fill="#000" />
        </mask>
      </defs>
      <g clipPath={`url(#${id}-disc)`}>
        <rect width="200" height="200" fill="#3aa8f2" />
        <g className="toon-land">
          {[0, 200].map((dx) => (
            <g key={dx} transform={`translate(${dx} 0)`}>
              {LAND.map((d) => (
                <path
                  key={d}
                  d={d}
                  fill="#6ed46a"
                  stroke={INK}
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
              ))}
            </g>
          ))}
        </g>
        <path
          d="M40 22C70 6 130 6 160 22C140 30 60 30 40 22Z"
          fill="#fff"
          stroke={INK}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <g className="toon-clouds">
          {[0, 200].map((dx) => (
            <g key={dx} transform={`translate(${dx} 0)`}>
              <Cloud x={30} y={62} />
              <Cloud x={120} y={112} s={0.8} />
              <Cloud x={70} y={164} s={0.9} />
            </g>
          ))}
        </g>
        <rect
          width="200"
          height="200"
          fill="#1a0b3a"
          opacity="0.32"
          mask={`url(#${id}-shade)`}
        />
        <ellipse
          cx="62"
          cy="52"
          rx="22"
          ry="11"
          fill="#fff"
          opacity="0.6"
          transform="rotate(-35 62 52)"
        />
        <circle cx="90" cy="34" r="5" fill="#fff" opacity="0.7" />
      </g>
      <circle
        cx="100"
        cy="100"
        r="96"
        fill="none"
        stroke={INK}
        strokeWidth="6"
      />
    </svg>
  );
}

function CartoonMoon() {
  const id = useId().replace(/:/g, "");
  const craters: [number, number, number][] = [
    [70, 66, 16],
    [128, 92, 22],
    [80, 132, 12],
    [140, 148, 9],
    [112, 44, 8],
  ];
  return (
    <svg className="toon toon-moon" viewBox="0 0 200 200" focusable="false">
      <defs>
        <clipPath id={`${id}-disc`}>
          <circle cx="100" cy="100" r="95" />
        </clipPath>
        <mask id={`${id}-shade`}>
          <rect width="200" height="200" fill="#fff" />
          <circle cx="84" cy="82" r="96" fill="#000" />
        </mask>
      </defs>
      <g clipPath={`url(#${id}-disc)`}>
        <rect width="200" height="200" fill="#e6e0f2" />
        {craters.map(([cx, cy, r]) => (
          <circle
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={r}
            fill="#b9b0cf"
            stroke={INK}
            strokeWidth="5"
          />
        ))}
        <rect
          width="200"
          height="200"
          fill="#1a0b3a"
          opacity="0.3"
          mask={`url(#${id}-shade)`}
        />
        <ellipse
          cx="64"
          cy="56"
          rx="20"
          ry="10"
          fill="#fff"
          opacity="0.7"
          transform="rotate(-35 64 56)"
        />
      </g>
      <circle
        cx="100"
        cy="100"
        r="95"
        fill="none"
        stroke={INK}
        strokeWidth="9"
      />
    </svg>
  );
}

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
            <CartoonEarth />
          </div>
          <div className="orbit-path">
            <div className="orbit-arm">
              <div className="orbit-moon">
                <div className="orbit-moon-face">
                  <CartoonMoon />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
