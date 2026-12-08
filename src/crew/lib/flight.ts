/**
 * "It went in the cart": when a piece is added, a copy of its photo flies
 * from the gallery into its new line in the cart drawer, and the line gives a
 * small pulse as it lands. The drawer still opens exactly as before; the
 * flight only shows where the piece went.
 *
 * Skipped when the visitor prefers reduced motion, when the browser has no
 * Web Animations, or when the photo is mostly off screen (for example when the
 * mobile buy bar was used far below the gallery).
 */

export { lineKey } from "./lineKey";

const FLIGHT_MS = 460;
const WAIT_MS = 900;

function reduced() {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

function mostlyVisible(rect: DOMRect) {
  const visibleHeight =
    Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
  return (
    rect.width > 0 && rect.height > 0 && visibleHeight / rect.height >= 0.35
  );
}

/** Resolves with the landing image once the drawer has drawn the line. */
function waitForLanding(key: string): Promise<HTMLElement | null> {
  const started = performance.now();
  return new Promise((resolve) => {
    const look = () => {
      const line = document.querySelector<HTMLElement>(
        `[data-line="${CSS.escape(key)}"]`,
      );
      const image = line?.querySelector<HTMLElement>(".line-media");
      if (image) {
        // Let the drawer finish sliding in so the target stops moving.
        const panel = line?.closest<HTMLElement>(".dlg-panel");
        const sliding = panel?.getAnimations?.() ?? [];
        void Promise.all(
          sliding.map((animation) => animation.finished.catch(() => undefined)),
        ).then(() => resolve(image));
        return;
      }
      if (performance.now() - started > WAIT_MS) resolve(null);
      else requestAnimationFrame(look);
    };
    look();
  });
}

export function flyToCart(
  source: HTMLImageElement | null | undefined,
  key: string,
) {
  if (!source || typeof document === "undefined" || reduced()) return;
  if (typeof source.animate !== "function") return;
  const from = source.getBoundingClientRect();
  if (!mostlyVisible(from)) return;

  const ghost = document.createElement("img");
  ghost.src = source.currentSrc || source.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  ghost.className = "fly";
  Object.assign(ghost.style, {
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
  });
  document.body.appendChild(ghost);
  // Belt and braces: a background tab pauses frames, so never leave the copy
  // (or a hidden thumbnail) behind, whatever happens to the flight.
  let landing: HTMLElement | null = null;
  const failsafe = window.setTimeout(
    () => {
      ghost.remove();
      if (landing) landing.style.visibility = "";
    },
    WAIT_MS + FLIGHT_MS + 1500,
  );

  void waitForLanding(key).then((target) => {
    if (!target) {
      window.clearTimeout(failsafe);
      ghost.remove();
      return;
    }
    landing = target;
    const to = target.getBoundingClientRect();
    // One scale for both axes keeps the photo undistorted; it lands centred.
    const scale = Math.max(to.width / from.width, to.height / from.height);
    const dx = to.left + to.width / 2 - (from.left + (from.width * scale) / 2);
    const dy = to.top + to.height / 2 - (from.top + (from.height * scale) / 2);
    target.style.visibility = "hidden";
    const flight = ghost.animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        {
          transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
          opacity: 1,
          offset: 0.85,
        },
        {
          transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
          opacity: 0,
        },
      ],
      {
        duration: FLIGHT_MS,
        easing: "cubic-bezier(0.65, 0, 0.35, 1)",
        fill: "forwards",
      },
    );
    const land = () => {
      window.clearTimeout(failsafe);
      target.style.visibility = "";
      ghost.remove();
      const line = target.closest<HTMLElement>("[data-line]");
      if (!line) return;
      line.removeAttribute("data-landed");
      void line.offsetWidth; // restart the pulse if the same line lands twice
      line.setAttribute("data-landed", "");
    };
    flight.finished.then(land, land);
  });
}
