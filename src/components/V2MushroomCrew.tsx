import { useEffect, useId, useState } from "react";

type Side = "left" | "right";

function ShroomHead({
  side,
  cap,
  stem,
}: {
  side: Side;
  cap: string;
  stem: string;
}) {
  return (
    <g className={`v2-shroom-lean v2-shroom-lean--${side}`}>
      <g className={`v2-shroom v2-shroom--${side}`}>
        <path
          className="v2-shroom-stem"
          d="M43 100c-5-15-4-27 5-38h18c9 11 10 23 5 38z"
          fill={`url(#${stem})`}
        />
        {/* The arm that holds the joint, then parties while the other holds. */}
        <g
          className={`v2-shroom-arm v2-shroom-arm--${side}`}
          aria-hidden="true"
        >
          <path
            className="v2-shroom-arm-path"
            d="M68 94C62 88 56 84 57 79"
            fill="none"
            stroke="#efe3c8"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle
            className="v2-shroom-hand"
            cx="57"
            cy="78"
            r="4.4"
            fill="#fff8ea"
            stroke="#2a1322"
            strokeWidth="1"
          />
        </g>
        <path
          className="v2-shroom-cap"
          d="M20 57c1-21 17-36 37-37 20-1 36 14 38 35 1 5-3 8-8 8H28c-5 0-9-3-8-8z"
          fill={`url(#${cap})`}
        />
        <g className="v2-shroom-spots">
          <circle cx="35" cy="35" r="3.5" />
          <circle cx="54" cy="26" r="4.5" />
          <circle cx="73" cy="38" r="3" />
          <circle cx="46" cy="47" r="2.2" />
        </g>
        <g className="v2-shroom-face">
          <ellipse className="v2-shroom-blush" cx="33" cy="68" rx="7" ry="4" />
          <ellipse className="v2-shroom-blush" cx="77" cy="68" rx="7" ry="4" />
          <ellipse className="v2-shroom-eye" cx="43" cy="60" rx="8.5" ry="7" />
          <ellipse className="v2-shroom-eye" cx="67" cy="60" rx="8.5" ry="7" />
          <g className="v2-shroom-pupil">
            <circle className="v2-shroom-iris" cx="43" cy="60" r="4.4" />
            <circle className="v2-shroom-pupil-core" cx="43" cy="60" r="2" />
            <circle className="v2-shroom-glint" cx="41.6" cy="58.4" r="1.2" />
          </g>
          <g className="v2-shroom-pupil">
            <circle className="v2-shroom-iris" cx="67" cy="60" r="4.4" />
            <circle className="v2-shroom-pupil-core" cx="67" cy="60" r="2" />
            <circle className="v2-shroom-glint" cx="65.6" cy="58.4" r="1.2" />
          </g>
          {side === "left" && (
            <g className="v2-shroom-glasses" aria-hidden="true">
              <ellipse cx="43" cy="60" rx="11" ry="9" />
              <ellipse cx="67" cy="60" rx="11" ry="9" />
              <path d="M54 58q1-2 2 0" />
              <path d="M32 57l-9-4M78 57l9-4" />
            </g>
          )}
          <path className="v2-shroom-lid" d="M34 57q9-7 18 0" />
          <path className="v2-shroom-lid" d="M58 57q9-7 18 0" />
          <path className="v2-shroom-mouth" d="M48 72q7 6 14 0" />
          {/* The open-mouth laugh: a wide grin that the joy cycle draws on. */}
          <path className="v2-shroom-grin" d="M42 73q18 18 36 0" />
          <ellipse
            className="v2-shroom-exhale"
            cx="55"
            cy="73.5"
            rx="3.2"
            ry="2.4"
            fill="#2a1322"
          />
        </g>
      </g>
    </g>
  );
}

/**
 * Two small mushroom heads passing a joint in front of the wordmark.
 *
 * Pure SVG + CSS so it costs one composited layer. One 10s loop:
 * left head drags, exhales a plume, passes the joint right; right head drags,
 * exhales, passes it back. The cherry always burns at the far end, the pupils
 * roll toward the joint and the caps sway.
 *
 * Decorative only; the wordmark behind it stays the accessible brand name.
 */
export function V2MushroomCrew() {
  const uid = useId().replace(/:/g, "");
  const capA = `v2-shroom-cap-a-${uid}`;
  const capB = `v2-shroom-cap-b-${uid}`;
  const stem = `v2-shroom-stem-${uid}`;
  const joint = `v2-shroom-joint-${uid}`;
  const glow = `v2-shroom-glow-${uid}`;
  const auraA = `v2-shroom-aura-a-${uid}`;
  const auraB = `v2-shroom-aura-b-${uid}`;

  // The crew celebrates every add-to-bag with a high five.
  const [highfive, setHighfive] = useState(false);
  useEffect(() => {
    let timer = 0;
    const onAdd = () => {
      setHighfive(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHighfive(false), 950);
    };
    window.addEventListener("crew:add-to-cart", onAdd);
    return () => {
      window.removeEventListener("crew:add-to-cart", onAdd);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <span
      className={`v2-shroom-crew${highfive ? " is-highfive" : ""}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 200 112" focusable="false">
        <defs>
          <radialGradient id={capA} cx="36%" cy="26%" r="78%">
            <stop offset="0%" stopColor="#ffd9ef" />
            <stop offset="42%" stopColor="#ff6fb4" />
            <stop offset="100%" stopColor="#8b1f5d" />
          </radialGradient>
          <radialGradient id={capB} cx="64%" cy="24%" r="78%">
            <stop offset="0%" stopColor="#e6ffd0" />
            <stop offset="40%" stopColor="#c9ef68" />
            <stop offset="100%" stopColor="#4d7a19" />
          </radialGradient>
          <linearGradient id={stem} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff8ea" />
            <stop offset="100%" stopColor="#cbb9a0" />
          </linearGradient>
          <linearGradient id={joint} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f4f1e9" />
            <stop offset="58%" stopColor="#fff8e2" />
            <stop offset="100%" stopColor="#ffd9a0" />
          </linearGradient>
          <radialGradient id={glow} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff4c9" />
            <stop offset="32%" stopColor="#ffb15c" />
            <stop offset="70%" stopColor="#ff5a1f" stopOpacity=".55" />
            <stop offset="100%" stopColor="#ff5a1f" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={auraA} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff6fb4" stopOpacity=".5" />
            <stop offset="70%" stopColor="#ff6fb4" stopOpacity=".14" />
            <stop offset="100%" stopColor="#ff6fb4" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={auraB} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c9ef68" stopOpacity=".45" />
            <stop offset="70%" stopColor="#c9ef68" stopOpacity=".12" />
            <stop offset="100%" stopColor="#c9ef68" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Psychedelic power glowing out of them: breathing auras. */}
        <ellipse
          className="v2-shroom-aura v2-shroom-aura--left"
          cx="55"
          cy="52"
          rx="56"
          ry="46"
          fill={`url(#${auraA})`}
        />
        <ellipse
          className="v2-shroom-aura v2-shroom-aura--right"
          cx="145"
          cy="52"
          rx="56"
          ry="46"
          fill={`url(#${auraB})`}
        />

        {/* Heads. The right head is the left head mirrored, so one face shape
            stays consistent and the pair reads as a matched set. */}
        <ShroomHead side="left" cap={capA} stem={stem} />
        <g transform="translate(200 0) scale(-1 1)">
          <ShroomHead side="right" cap={capB} stem={stem} />
        </g>

        {/* Twinkling spores drifting off the caps. */}
        <g className="v2-shroom-sparkles" fill="#fff3c9" aria-hidden="true">
          <path
            transform="translate(26 16)"
            d="M0-6L1.5-1.5L6 0L1.5 1.5L0 6L-1.5 1.5L-6 0L-1.5-1.5Z"
          />
          <path
            transform="translate(88 10) scale(.7)"
            d="M0-6L1.5-1.5L6 0L1.5 1.5L0 6L-1.5 1.5L-6 0L-1.5-1.5Z"
          />
          <path
            transform="translate(114 20) scale(.8)"
            d="M0-6L1.5-1.5L6 0L1.5 1.5L0 6L-1.5 1.5L-6 0L-1.5-1.5Z"
          />
          <path
            transform="translate(176 14) scale(.6)"
            d="M0-6L1.5-1.5L6 0L1.5 1.5L0 6L-1.5 1.5L-6 0L-1.5-1.5Z"
          />
        </g>

        {/* The high-five burst, only on add-to-bag. */}
        <path
          className="v2-shroom-highfive-star"
          transform="translate(100 48)"
          d="M0-11L2.6-2.6L11 0L2.6 2.6L0 11L-2.6 2.6L-11 0L-2.6-2.6Z"
          fill="#fec652"
          aria-hidden="true"
        />

        {/* Exhaled smoke, in front of the faces. Each side only opens during
            its own exhale window; the circles keep rising while it is open. */}
        <g className="v2-shroom-puffs v2-shroom-puffs--left" fill="#f4f1e9">
          <circle cx="55" cy="72" r="2.6" />
          <circle cx="51" cy="69" r="3.4" />
          <circle cx="59" cy="67" r="4.2" />
          <circle cx="48" cy="64" r="5" />
        </g>
        <g className="v2-shroom-puffs v2-shroom-puffs--right" fill="#f4f1e9">
          <circle cx="145" cy="72" r="2.6" />
          <circle cx="149" cy="69" r="3.4" />
          <circle cx="141" cy="67" r="4.2" />
          <circle cx="152" cy="64" r="5" />
        </g>

        {/* One joint, passed mouth to mouth. It slides between the two mouths;
            the cherry that is away from the mouth stays lit. */}
        <g className="v2-shroom-joint">
          <rect
            x="54"
            y="73.5"
            width="64"
            height="5"
            rx="2.5"
            fill={`url(#${joint})`}
          />
          <path
            d="M60 76h52"
            stroke="rgba(72, 40, 24, .18)"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="54" cy="76" r="3.1" fill="#9e341c" />
          <circle cx="118" cy="76" r="3.1" fill="#9e341c" />
          <circle
            className="v2-shroom-cherry-glow v2-shroom-cherry-glow--left"
            cx="54"
            cy="76"
            r="7"
            fill={`url(#${glow})`}
          />
          <circle
            className="v2-shroom-cherry-glow v2-shroom-cherry-glow--right"
            cx="118"
            cy="76"
            r="7"
            fill={`url(#${glow})`}
          />
          <g className="v2-shroom-wisp v2-shroom-wisp--left" fill="#f4f1e9">
            <circle cx="52" cy="70" r="1.8" />
            <circle cx="49" cy="64" r="2.4" />
            <circle cx="46" cy="57" r="3" />
          </g>
          <g className="v2-shroom-wisp v2-shroom-wisp--right" fill="#f4f1e9">
            <circle cx="120" cy="70" r="1.8" />
            <circle cx="123" cy="64" r="2.4" />
            <circle cx="126" cy="57" r="3" />
          </g>
          {/* Raw embers lifting off the burning cherry. */}
          <g className="v2-shroom-embers" fill="#ffb15c" aria-hidden="true">
            <circle cx="53" cy="73" r="1.3" />
            <circle cx="56" cy="74" r="1" />
            <circle cx="117" cy="73" r="1.3" />
            <circle cx="120" cy="74" r="1" />
          </g>
        </g>
      </svg>
    </span>
  );
}
