import { useId, useRef } from "react";
import { useScenePause } from "../lib/useScenePause";

/**
 * Cartoon extras for the contact page's Earth (EarthMoon.tsx).
 *
 * MushroomCrew: two magic mushrooms on a little grassy hill on top of the
 * Earth, sharing a blunt. Each takes two puffs, blows the smoke out, then
 * reaches across and hands it over. One 16 s loop drives both: the second
 * mushroom is the first mirrored, running half a loop behind, so the hands
 * always meet at the same point when the blunt changes hands.
 *
 * SolarSystem: the Sun in the corner of the panel, its rays turning, and the
 * seven other planets going round it on tilted, flattened orbits, with an
 * asteroid belt and a passing comet.
 *
 * Everything is decorative (the parent is aria-hidden) and pure CSS
 * animation; reduced motion and the "still" graphics budget leave each piece
 * at a resting pose given by its base styles.
 */

const INK = "#140d22";

/* Arm geometry, in the crew SVG's units (viewBox 240 x 160). The arm is drawn
   pointing right from the shoulder; crew.css turns it, stretches the limb and
   slides the hand out along it. Poses (computed from these points):
     rest  -41 deg, length 14   (blunt held up in front of the chest)
     puff -121 deg, length 11.7 (hand at the mouth, 95,94)
     pass -11.9 deg, length 19.4 (hand at 120,100, where the other's meets) */
const SHOULDER = { x: 101, y: 104 };
const ARM = 14;

function Mushroom({ variant }: { variant: "acid" | "dream" }) {
  const cx = 90;
  const hand = { x: SHOULDER.x + ARM, y: SHOULDER.y };
  return (
    <g className={`mm mm--${variant}`}>
      {/* Outer arm, resting on the hip. */}
      <path
        d={`M${cx - 11} 102 Q${cx - 22} 106 ${cx - 19} 114`}
        fill="none"
        stroke={INK}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d={`M${cx - 11} 102 Q${cx - 22} 106 ${cx - 19} 114`}
        fill="none"
        stroke="#f6ecd9"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {/* Stem: the body, with the face on it. */}
      <path
        d={`M${cx - 13} 126 C${cx - 15} 104 ${cx - 12} 82 ${cx - 9} 68 L${cx + 9} 68 C${cx + 12} 82 ${cx + 15} 104 ${cx + 13} 126 Z`}
        fill="#f6ecd9"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d={`M${cx - 11} 120 C${cx - 12} 104 ${cx - 10} 86 ${cx - 7} 72`}
        fill="none"
        stroke="#d9c7a8"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Cap: a wide bell, gills underneath, a shine on top. */}
      <path
        d={`M${cx - 30} 70 C${cx - 31} 44 ${cx - 15} 27 ${cx + 1} 27 C${cx + 19} 27 ${cx + 33} 44 ${cx + 31} 70 C${cx + 16} 77 ${cx - 15} 77 ${cx - 30} 70 Z`}
        className="mm-cap"
        stroke={INK}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d={`M${cx - 26} 69 C${cx - 12} 74 ${cx + 13} 74 ${cx + 27} 69`}
        fill="none"
        className="mm-gills"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <ellipse
        cx={cx - 11}
        cy="40"
        rx="7"
        ry="4"
        fill="#fff"
        opacity="0.55"
        transform={`rotate(-28 ${cx - 11} 40)`}
      />
      {/* Spots in the artworks' own colours (lime, orange, pink, cyan,
          lavender: the five prints' tints). */}
      {variant === "dream" ? (
        <g stroke={INK} strokeWidth="1.4">
          <circle cx={cx + 12} cy="42" r="4.2" fill="#f2a0c4" />
          <circle cx={cx - 3} cy="35" r="2.8" fill="#83d6ef" />
          <circle cx={cx + 21} cy="58" r="3" fill="#83d6ef" />
          <circle cx={cx - 20} cy="58" r="3.4" fill="#f2a0c4" />
          <circle cx={cx + 2} cy="55" r="2.2" fill="#c9ef68" />
        </g>
      ) : (
        <g stroke={INK} strokeWidth="1.4">
          <path
            d={`M${cx - 27} 58 C${cx - 14} 50 ${cx + 14} 50 ${cx + 28} 58`}
            fill="none"
            stroke="#c9ef68"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx={cx + 1} cy="32" r="4.6" fill="#c9ef68" />
          <circle cx={cx + 15} cy="44" r="2.6" fill="#b9a3ff" />
          <circle cx={cx - 13} cy="43" r="2.2" fill="#83d6ef" />
        </g>
      )}
      {/* Face, turned toward the other: sleepy lids, blush, a grin. */}
      <g>
        {[cx - 1, cx + 9].map((x) => (
          <g key={x}>
            <circle
              cx={x}
              cy="85"
              r="3.6"
              fill="#ffe1e1"
              stroke={INK}
              strokeWidth="1.4"
            />
            <circle cx={x + 0.8} cy="86" r="1.6" fill={INK} />
            <path
              d={`M${x - 4.1} 85 A4.1 4.1 0 0 1 ${x + 4.1} 85 Z`}
              fill="#f6ecd9"
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
        ))}
        <ellipse
          cx={cx - 5}
          cy="92"
          rx="3"
          ry="1.7"
          fill="#ff9db8"
          opacity="0.8"
        />
        <ellipse
          cx={cx + 13}
          cy="92"
          rx="3"
          ry="1.7"
          fill="#ff9db8"
          opacity="0.8"
        />
        <path
          d={`M${cx + 1} 93.5 Q${cx + 5} 97.5 ${cx + 9} 93.5`}
          fill="none"
          stroke={INK}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {variant === "dream" && (
          <g className="mm-glasses">
            <path
              d={`M${cx - 5.5} 85 L${cx - 12} 82.5 M${cx + 3} 84.6 Q${cx + 4} 82.8 ${cx + 5} 84.6`}
              fill="none"
              stroke={INK}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {[cx - 1, cx + 9].map((x) => (
              <circle
                key={x}
                cx={x}
                cy="85"
                r="4.6"
                fill="url(#mm-lens)"
                stroke={INK}
                strokeWidth="1.7"
              />
            ))}
            <path
              d={`M${cx - 3.4} 83 l1.6 -1.2 M${cx + 6.6} 83 l1.6 -1.2`}
              stroke="#fff"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>
      {/* Inner arm with the blunt. */}
      <g className="mm-arm">
        <line
          className="mm-limb"
          x1={SHOULDER.x}
          y1={SHOULDER.y}
          x2={hand.x}
          y2={hand.y}
          stroke={INK}
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <line
          className="mm-limb"
          x1={SHOULDER.x}
          y1={SHOULDER.y}
          x2={hand.x}
          y2={hand.y}
          stroke="#f6ecd9"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <g className="mm-hand">
          <g
            className="mm-blunt"
            transform={`translate(${hand.x} ${hand.y}) rotate(101)`}
          >
            <rect
              x="-3"
              y="-2.3"
              width="21"
              height="4.6"
              rx="2.3"
              fill="#8b5a2b"
              stroke={INK}
              strokeWidth="1.4"
            />
            <path
              d="M3 -2 L3 2 M9 -2 L9 2"
              stroke="#6a4020"
              strokeWidth="0.9"
            />
            <circle
              className="mm-glow"
              cx="18.5"
              cy="0"
              r="3.6"
              fill="#ffb347"
            />
            <circle
              cx="18.5"
              cy="0"
              r="2.4"
              fill="#ff5a1f"
              stroke={INK}
              strokeWidth="1"
            />
          </g>
          <circle
            cx={hand.x}
            cy={hand.y}
            r="3.6"
            fill="#f6ecd9"
            stroke={INK}
            strokeWidth="1.6"
          />
        </g>
      </g>
    </g>
  );
}

/** Exhaled smoke: three puffs, staggered, drawn over both mushrooms. */
function Smoke() {
  return (
    <>
      {[0, 0.22, 0.44].map((delay, index) => (
        <circle
          key={delay}
          className="mm-smoke"
          cx={97}
          cy={93}
          r={5 - index}
          style={{ ["--smoke-delay" as string]: `${delay}s` }}
        />
      ))}
    </>
  );
}

export function MushroomCrew() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="toon-crew" viewBox="0 0 240 160" focusable="false">
      <defs>
        <radialGradient id={`${id}-sky`} cx="50%" cy="80%" r="60%">
          <stop offset="0" stopColor="#8fd3ff" stopOpacity="0.7" />
          <stop offset="0.55" stopColor="#6aa8ff" stopOpacity="0.25" />
          <stop offset="1" stopColor="#6aa8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mm-lens" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2a0c4" stopOpacity="0.92" />
          <stop offset="1" stopColor="#83d6ef" stopOpacity="0.92" />
        </linearGradient>
        {/* The sky shows only off the planet. */}
        <mask
          id={`${id}-air`}
          maskUnits="userSpaceOnUse"
          x="-40"
          y="-40"
          width="320"
          height="260"
        >
          <rect x="-40" y="-40" width="320" height="260" fill="#fff" />
          <circle cx="120" cy="246.2" r="125.2" fill="#000" />
        </mask>
        <linearGradient id={`${id}-hill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7be07a" />
          <stop offset="1" stopColor="#3fae5a" />
        </linearGradient>
      </defs>
      {/* A patch of sky over the hill: the atmosphere, seen edge on. */}
      <ellipse
        cx="120"
        cy="112"
        rx="128"
        ry="86"
        fill={`url(#${id}-sky)`}
        mask={`url(#${id}-air)`}
      />
      <g className="mm-cloud">
        <SmallCloud x={20} y={52} />
      </g>
      <g className="mm-cloud mm-cloud--b">
        <SmallCloud x={196} y={36} s={0.8} />
      </g>
      <Mushroom variant="acid" />
      <g transform="matrix(-1 0 0 1 240 0)">
        <g className="mm-b">
          <Mushroom variant="dream" />
        </g>
      </g>
      <Smoke />
      <g transform="matrix(-1 0 0 1 240 0)">
        <g className="mm-b">
          <Smoke />
        </g>
      </g>
      {/* The hill: its foot follows the Earth's curve (r 125.2 about
          120,246.2 at this scale), so it sits on the planet's outline. */}
      <path
        d="M36 153.4 C58 98 182 98 204 153.4 A125.2 125.2 0 0 0 36 153.4 Z"
        fill={`url(#${id}-hill)`}
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M58 128 C80 112 160 112 182 128"
        fill="none"
        stroke="#a7f0a0"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.7"
      />
      <g fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round">
        <path d="M62 121 l2 -6 l2 6 M68 118 l1 -5 l2 5" />
        <path d="M112 111 l2 -6 l2 6" />
        <path d="M128 111 l1.5 -5 l2 5" />
        <path d="M170 118 l2 -6 l2 6 M176 121 l1 -5 l2 5" />
      </g>
      <g>
        <circle
          cx="121"
          cy="104"
          r="2.6"
          fill="#ffd23f"
          stroke={INK}
          strokeWidth="1.2"
        />
        <path d="M121 107 v4" stroke={INK} strokeWidth="1.4" />
      </g>
    </svg>
  );
}

function SmallCloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const puffs: [number, number, number][] = [
    [0, 0, 6],
    [8, -4, 7.5],
    [16, 0, 6],
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {puffs.map(([cx, cy, r], i) => (
        <circle key={`o${i}`} cx={cx} cy={cy} r={r + 2} fill={INK} />
      ))}
      {puffs.map(([cx, cy, r], i) => (
        <circle key={`f${i}`} cx={cx} cy={cy} r={r} fill="#fff" />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------------ */

type Planet = {
  name: string;
  /** Orbit radius, % of the panel's width. */
  r: number;
  /** Seconds per turn. */
  t: number;
  /** Resting angle in degrees, also where the turn starts. */
  a: number;
};

const PLANETS: readonly Planet[] = [
  { name: "mercury", r: 10, t: 9, a: 210 },
  { name: "venus", r: 14.5, t: 15, a: 40 },
  { name: "mars", r: 23, t: 30, a: 150 },
  { name: "jupiter", r: 36, t: 70, a: 105 },
  { name: "saturn", r: 47, t: 100, a: 160 },
  { name: "uranus", r: 58, t: 135, a: 75 },
  { name: "neptune", r: 68, t: 170, a: 128 },
];

const orbitStyle = (r: number, t: number, a: number) =>
  ({
    "--r": r,
    "--t": `${t}s`,
    "--a": `${a}deg`,
    // Start the turn at the resting angle.
    "--d": `${(-(a / 360) * t).toFixed(2)}s`,
  }) as React.CSSProperties;

/**
 * The planets on their orbits. On the contact page the sun sits in the
 * middle and Earth is drawn separately (it carries the mushroom crew); on
 * the About page the black hole is the centre, so there is no sun and
 * Earth flies with the others.
 */
export function SolarSystem({
  sun = true,
  earth = false,
  className = "",
}: {
  sun?: boolean;
  earth?: boolean;
  className?: string;
}) {
  const root = useRef<HTMLDivElement | null>(null);
  useScenePause(root);
  return (
    <div ref={root} className={`sol ${className}`.trim()}>
      {earth ? (
        <div
          className="sol-orbit sol-orbit--earth"
          style={orbitStyle(19, 46, 300)}
        >
          <div className="sol-arm">
            <span className="sol-planet sol-planet--earth" />
          </div>
        </div>
      ) : (
        <div
          className="sol-orbit sol-orbit--earth"
          style={orbitStyle(19, 1, 0)}
        />
      )}
      <div className="sol-orbit sol-belt" style={orbitStyle(29, 240, 0)}>
        <div className="sol-arm sol-belt-dust" />
      </div>
      {PLANETS.map((planet) => (
        <div
          key={planet.name}
          className="sol-orbit"
          style={orbitStyle(planet.r, planet.t, planet.a)}
        >
          <div className="sol-arm">
            <span className={`sol-planet sol-planet--${planet.name}`} />
          </div>
        </div>
      ))}
      {sun && (
        <div className="sol-sun">
          <svg viewBox="0 0 100 100" focusable="false">
            <g className="sol-rays">
              {Array.from({ length: 12 }, (_, index) => (
                <path
                  key={index}
                  d={
                    index % 2
                      ? "M50 4 L55 16 L45 16 Z"
                      : "M50 0 L56.5 15 L43.5 15 Z"
                  }
                  transform={`rotate(${index * 30} 50 50)`}
                  fill={index % 2 ? "#ffb43a" : "#ffd23f"}
                  stroke={INK}
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              ))}
            </g>
            <circle
              cx="50"
              cy="50"
              r="33"
              fill="#ffc93a"
              stroke={INK}
              strokeWidth="3"
            />
            <path
              d="M35 64 A22 22 0 0 0 72 52 A28 28 0 0 1 35 64 Z"
              fill="#ff9f2e"
              opacity="0.8"
            />
            <circle cx="40" cy="38" r="7" fill="#fff6c8" opacity="0.8" />
            <circle cx="58" cy="60" r="3" fill="#ffb020" />
            <circle cx="64" cy="42" r="2" fill="#ffb020" />
          </svg>
        </div>
      )}
      <span className="sol-comet" />
    </div>
  );
}
