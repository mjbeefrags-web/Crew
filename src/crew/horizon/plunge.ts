import { prefersReducedMotion } from "../../lib/motion";
import { fall as sayFall } from "../sound/sound";

/** Where the hole is on screen right now (CSS px); the voyage keeps it current. */
export const holeOnScreen = { x: 0, y: 0 };

/** The colour last chosen on each piece's plate during the flight (by slug),
 *  so falling through the horizon lands on the piece in that colour. */
export const voyageChoice = new Map<string, string>();
/** The piece whose colour was chosen most recently (its slug, or ""). */
export const voyageLastChoice = { slug: "" };

/**
 * Fall into the black hole on the way to another page.
 *
 * The card that was clicked is pulled toward the hole, spinning and
 * shrinking, while the shadow (a black disc with the photon ring at its
 * edge) swells from the hole's position until it covers the screen. Then
 * `go` navigates; the next page's own curtain carries the arrival, and the
 * dark lifts away.
 *
 * Falling accelerates, so this one movement uses ease-in. Reduced motion,
 * or a browser without the Web Animations API, simply goes.
 */
export function plunge(
  card: HTMLElement | null,
  origin: { x: number; y: number },
  go: () => void,
) {
  if (
    typeof document === "undefined" ||
    prefersReducedMotion() ||
    typeof document.body.animate !== "function"
  ) {
    go();
    return;
  }
  const BASE = 200;
  const reach = Math.hypot(
    Math.max(origin.x, innerWidth - origin.x),
    Math.max(origin.y, innerHeight - origin.y),
  );
  const disc = document.createElement("div");
  disc.className = "plunge";
  disc.setAttribute("aria-hidden", "true");
  Object.assign(disc.style, {
    left: `${origin.x - BASE / 2}px`,
    top: `${origin.y - BASE / 2}px`,
  });
  document.body.append(disc);

  const DURATION = 720;
  sayFall(DURATION / 1000, true);
  const fall = "cubic-bezier(0.55, 0, 0.9, 0.4)";
  disc.animate(
    [
      { transform: "scale(0.02)" },
      { transform: `scale(${((reach * 2.2) / BASE).toFixed(2)})` },
    ],
    {
      duration: DURATION,
      easing: fall,
      fill: "forwards",
    },
  );

  if (card) {
    const box = card.getBoundingClientRect();
    const dx = origin.x - (box.left + box.width / 2);
    const dy = origin.y - (box.top + box.height / 2);
    const start = getComputedStyle(card).transform;
    card.animate(
      [
        {
          transform: start === "none" ? "none" : start,
          opacity: 1,
          filter: "blur(0px) brightness(1)",
        },
        {
          transform: `${start === "none" ? "" : start} translate(${dx}px, ${dy}px) scale(0.04) rotate(-220deg)`,
          opacity: 0,
          filter: "blur(4px) brightness(2.4)",
        },
      ],
      { duration: DURATION * 0.8, easing: fall, fill: "forwards" },
    );
  }

  window.setTimeout(() => {
    go();
    // Let the new page mount under the dark, then lift it.
    window.setTimeout(() => {
      const out = disc.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 420,
        easing: "ease-out",
        fill: "forwards",
      });
      out.onfinish = () => disc.remove();
    }, 120);
  }, DURATION);
}
