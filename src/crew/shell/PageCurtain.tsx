import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { runPull, type PullRun } from "../lib/pull";
import { copyCanvas } from "../lib/still";
import {
  FALL,
  flight,
  flightTransform,
  RISE,
  type Waypoint,
} from "../lib/orbit";
import { OrbitLoader } from "../ui/OrbitLoader";
import { markPageEnter, settlePageEnter } from "../lib/reveal";

/**
 * The page change: the page is pulled into a black hole and the next one is
 * thrown out of it. A blink, with detail in it (under the header, so the
 * navigation never leaves):
 *
 * - Leaving (~0.7 s): a hole opens at the point you clicked. Its edge is a
 *   lit photon ring with hot arcs racing round it; specks of light spiral
 *   in, winding faster as they fall (lib/pull.ts); and the page itself is
 *   screen stays whole while its pieces are flown round the hole in 3D,
 *   each at its own depth (parallax), corner to corner, Kepler-paced: right,
 *   top left, bottom right, left, through the horizon and spat out to the
 *   top, one last swing, then in for good (lib/orbit.ts).
 * - Arriving (~0.5 s): the dark opens from the centre as an iris whose
 *   edge is the photon ring, the light is thrown back out, and the new
 *   page is spat out of the hole to the top left, swung across, and comes
 *   to rest, while its content rises into place.
 * - Browsers that cannot animate the mask (no @property) keep the earlier
 *   motion: the panel lifts away, its bottom edge lit like the disk.
 *
 * - A click on a link to another page drops the panel at once. React Router
 *   keeps the old page on screen while the new page's code downloads, so
 *   without this a slow connection would show nothing happening.
 * - If the wait is long enough to notice, the badge's four-point star pulses
 *   on the panel: that is the loading screen.
 * - The new page renders underneath; the panel lifts on the next frame after
 *   it is there, so nothing waits for the animation.
 * - Skipped for the first render (the intro covers it), for stepping between
 *   looks, for the card-to-product morph (it has its own transition), and for
 *   people who prefer reduced motion. Back and Forward get the lift when the
 *   page arrives.
 */

const LIFT_MS = 420;
/** Long enough to follow the whole slide round the hole, frame by frame. */
const SWELL_MS = 680;
/** The hole disc's radius in CSS px before scaling (crew.css). */
const HOLE_RADIUS = 60;
const IRIS_MS = 520;
let pull: PullRun | null = null;
const mainElement = () => document.getElementById("main");
/**
 * A copy of the page as it is on screen, made at the click while the old
 * page is still in the DOM (React renders the new one just after). The copy
 * is what falls into the hole; the new page waits under the dark.
 */
function makeGhost(): HTMLElement | null {
  const main = mainElement();
  if (!main) return null;
  const box = main.getBoundingClientRect();
  const copy = main.cloneNode(true) as HTMLElement;
  copy.removeAttribute("id");
  for (const element of copy.querySelectorAll("[id]"))
    element.removeAttribute("id");
  // As it is on screen: no arrival or scroll reveals replaying in the copy.
  for (const element of copy.querySelectorAll("[data-reveal]"))
    element.removeAttribute("data-reveal");
  // Canvases are copied blank: give them their pixels (WebGL scenes
  // redraw for it, lib/still.ts).
  const from = main.querySelectorAll("canvas");
  copy.querySelectorAll("canvas").forEach((canvas, index) => {
    const source = from[index];
    if (!source || source.width * source.height > 6_000_000) return;
    canvas.width = source.width;
    canvas.height = source.height;
    copyCanvas(source, canvas);
  });
  Object.assign(copy.style, {
    position: "absolute",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    margin: "0",
  });
  const ghost = document.createElement("div");
  ghost.className = "curtain-ghost";
  ghost.append(copy);
  return ghost;
}

function dropGhost(panel: HTMLElement) {
  panel.querySelector(".curtain-ghost")?.remove();
}

/** Cancel what the page change did to the page content. */
function releaseMain() {
  const main = mainElement();
  for (const animation of main?.getAnimations?.({ subtree: true }) ?? [])
    if (animation.id === "pull") animation.cancel();
}

/** The pieces of a page that fly on their own: headings, copy, photos,
 *  cards, buttons, the ones on screen, outermost first, at most 40. */
const PIECES =
  "h1, h2, h3, p, img, picture, figure, canvas, video, button, li, article, [class*='card'], [class*='plate']";
function piecesOf(root: HTMLElement) {
  const picked: HTMLElement[] = [];
  for (const element of root.querySelectorAll<HTMLElement>(PIECES)) {
    if (picked.length >= 40) break;
    if (picked.some((outer) => outer.contains(element))) continue;
    const box = element.getBoundingClientRect();
    if (
      box.width < 8 ||
      box.height < 8 ||
      box.bottom < 0 ||
      box.top > innerHeight ||
      box.right < 0 ||
      box.left > innerWidth
    )
      continue;
    if (getComputedStyle(element).display === "inline") continue;
    picked.push(element);
  }
  return picked;
}

/**
 * Fly a page's pieces along a flight, each at its own depth: the screen
 * stays whole and still, and what is on it is carried round the hole, near
 * things (small type, buttons) swinging wide, far things (big photos, the
 * backdrop) less, a beat behind: parallax, so you can feel where you are.
 * Every piece's vanishing point is the hole, so all of them fall into it.
 */
function flyPieces(
  root: HTMLElement,
  hole: { x: number; y: number },
  points: readonly Waypoint[],
  atRest: { start: boolean; end: boolean },
  duration: number,
  id?: string,
) {
  const size = { width: innerWidth, height: innerHeight };
  const path = flight(points, size, atRest, 72);
  const screen = innerWidth * innerHeight;
  for (const [index, piece] of piecesOf(root).entries()) {
    const box = piece.getBoundingClientRect();
    // Bigger is farther: a full-screen photo barely swings, a line of type
    // swings wide. A little jitter so neighbours don't move as one.
    const share = Math.min(1, (box.width * box.height) / screen);
    const depth = 1.25 - 0.7 * Math.sqrt(share) + ((index * 37) % 11) / 55;
    piece.style.transformOrigin = `${Math.round(hole.x - box.left)}px ${Math.round(hole.y - box.top)}px`;
    const frames: Keyframe[] = path.map((frame) => ({
      offset: frame.offset,
      transform: flightTransform({
        ...frame,
        x: frame.x * depth,
        y: frame.y * depth,
        z: frame.z * (frame.z < 0 ? 1 : depth),
        ry: frame.ry * depth,
        rx: frame.rx * depth,
      }),
      opacity: frame.opacity,
    }));
    if (atRest.end) frames[frames.length - 1]!.transform = "none";
    piece.animate(frames, {
      id,
      duration,
      // Far pieces trail the near ones by a few frames.
      delay: Math.round((1.3 - depth) * 40),
      easing: "linear",
      fill: atRest.end ? "backwards" : "both",
    });
  }
}
/** Masks and animatable registered properties: the horizon iris. */
const irisSupported = () =>
  typeof CSS !== "undefined" &&
  "registerProperty" in CSS &&
  (CSS.supports("mask-image", "radial-gradient(black, white)") ||
    CSS.supports("-webkit-mask-image", "radial-gradient(black, white)"));
let swelling: Animation | null = null;
const LOADING_AFTER_MS = 160;
const MAX_WAIT_MS = 4000;

let skipNext = false;
/** The next page change already has its own transition (the photo morph). */
export function skipNextCurtain() {
  skipNext = true;
}

const reduced = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const steppingLooks = (from: string, to: string) =>
  from.startsWith("/looks") && to.startsWith("/looks");

let loadingTimer = 0;
let failsafe = 0;

function uncover(panel: HTMLElement) {
  window.clearTimeout(loadingTimer);
  window.clearTimeout(failsafe);
  for (const animation of panel.getAnimations?.({ subtree: true }) ?? [])
    animation.cancel();
  pull?.cancel();
  pull = null;
  releaseMain();
  dropGhost(panel);
  panel.dataset.state = "idle";
  delete panel.dataset.loading;
  delete panel.dataset.pull;
}

/** Panel down, the star after a beat; never down for longer than MAX_WAIT_MS.
 *  With a point (a click), the dark swells out of it. */
function cover(
  panel: HTMLElement,
  point?: { x: number; y: number },
  ghost?: HTMLElement | null,
) {
  for (const animation of panel.getAnimations?.({ subtree: true }) ?? [])
    animation.cancel();
  window.clearTimeout(loadingTimer);
  window.clearTimeout(failsafe);
  panel.dataset.state = "cover";
  delete panel.dataset.loading;
  swelling = null;
  pull?.cancel();
  pull = null;
  releaseMain();
  dropGhost(panel);
  if (point) {
    const reach =
      Math.hypot(
        Math.max(point.x, innerWidth - point.x),
        Math.max(point.y, innerHeight - point.y),
      ) + 2;
    const at = `at ${Math.round(point.x)}px ${Math.round(point.y)}px`;
    if (irisSupported()) {
      // The hole: dark inside, the lit ring at its edge (crew.css).
      panel.dataset.pull = "";
      // A disc of fixed size, scaled from the click point: transform runs
      // on the compositor, so it keeps going while the next page loads.
      const hole = panel.querySelector<HTMLElement>(".curtain-hole");
      if (hole) {
        hole.style.left = `${Math.round(point.x)}px`;
        hole.style.top = `${Math.round(point.y)}px`;
        swelling = hole.animate(
          [
            { transform: "translate(-50%, -50%) scale(0)" },
            {
              transform: `translate(-50%, -50%) scale(${((reach + 60) / HOLE_RADIUS).toFixed(2)})`,
            },
          ],
          {
            duration: SWELL_MS,
            // Stays small while the page slides round it, then swallows
            // everything in the last stretch.
            easing: "cubic-bezier(0.75, 0, 0.95, 0.35)",
            fill: "forwards",
          },
        );
      }
      const canvas = panel.querySelector("canvas");
      if (canvas) pull = runPull(canvas, "in", point, reach, SWELL_MS);
      if (ghost) {
        panel.prepend(ghost);
        // The screen stays whole; its pieces are flown corner to corner
        // round the hole, once through the horizon and out, then in for
        // good (lib/orbit.ts), each at its own depth.
        flyPieces(ghost, point, FALL, { start: true, end: false }, SWELL_MS);
      }
    } else
      swelling = panel.animate(
        [
          { clipPath: `circle(0px ${at})` },
          { clipPath: `circle(${Math.round(reach)}px ${at})` },
        ],
        {
          duration: SWELL_MS,
          easing: "cubic-bezier(0.45, 0, 0.85, 0.4)",
        },
      );
  }
  loadingTimer = window.setTimeout(() => {
    panel.dataset.loading = "";
  }, LOADING_AFTER_MS);
  // A background tab pauses frames, and a click may not lead anywhere:
  // never leave the content covered.
  failsafe = window.setTimeout(() => uncover(panel), MAX_WAIT_MS + LIFT_MS);
}

function lift(panel: HTMLElement) {
  window.clearTimeout(loadingTimer);
  const open = () => {
    if (panel.dataset.state !== "cover") return;
    delete panel.dataset.loading;
    const iris = irisSupported();
    // The new page is under the dark: let go of the old one's pull, and
    // throw the new one out of the ring, settling from slightly too close.
    for (const animation of panel.getAnimations?.({ subtree: true }) ?? [])
      animation.cancel();
    delete panel.dataset.pull;
    dropGhost(panel);
    releaseMain();
    const main = mainElement();
    if (iris && main) {
      // Spat out of the hole at the centre of the screen, where the light
      // comes out: the new page's pieces are thrown to the top left, swung
      // across, and come to rest, each at its own depth.
      flyPieces(
        main,
        { x: innerWidth / 2, y: innerHeight / 2 },
        RISE,
        { start: false, end: true },
        IRIS_MS,
        "pull",
      );
      const canvas = panel.querySelector("canvas");
      if (canvas)
        pull = runPull(
          canvas,
          "out",
          { x: innerWidth / 2, y: innerHeight / 2 },
          Math.hypot(innerWidth, innerHeight) / 2,
          IRIS_MS,
        );
    }
    const animation = iris
      ? panel.animate(
          [
            { "--iris": "-120px" },
            {
              "--iris": `${Math.round(Math.hypot(innerWidth, innerHeight) / 2 + 140)}px`,
            },
          ],
          {
            duration: IRIS_MS,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards",
          },
        )
      : panel.animate(
          [{ transform: "translateY(0)" }, { transform: "translateY(-100%)" }],
          {
            duration: LIFT_MS,
            easing: "cubic-bezier(0.65, 0, 0.35, 1)",
            fill: "forwards",
          },
        );
    animation.finished.then(
      () => {
        uncover(panel);
        settlePageEnter();
      },
      () => undefined, // cancelled by a newer page change
    );
  };
  // Let the dark finish swelling before it opens again.
  const pending = swelling;
  swelling = null;
  if (pending && pending.playState === "running")
    pending.finished.then(open, () => undefined);
  else open();
}

/** Lifts once the page is there (no Suspense fallback on screen). */
function liftWhenReady(panel: HTMLElement) {
  const started = performance.now();
  let frame = 0;
  let lifting = false;
  const check = () => {
    if (
      document.querySelector("main .page-loading") &&
      performance.now() - started < MAX_WAIT_MS
    ) {
      frame = requestAnimationFrame(check);
      return;
    }
    lifting = true;
    lift(panel);
  };
  // Two frames: the cover (and the new page under it) paints first.
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(check);
  });
  return () => {
    cancelAnimationFrame(frame);
    // Superseded before lifting: uncover; a newer change covers again at once.
    if (!lifting) uncover(panel);
  };
}

export function PageCurtain() {
  const { pathname } = useLocation();
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);

  // Drop the panel the moment a link to another page is clicked. This runs
  // after React's handlers, so a morph link has already called skipNextCurtain.
  useEffect(() => {
    if (panel.current && irisSupported()) panel.current.dataset.iris = "";
    const onClick = (event: MouseEvent) => {
      const element = panel.current;
      if (
        !element ||
        skipNext ||
        reduced() ||
        typeof element.animate !== "function"
      )
        return;
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.target === "_blank" ||
        link.hasAttribute("download")
      )
        return;
      const url = new URL(link.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        url.pathname.startsWith("/admin")
      )
        return;
      // The router has usually already changed the address; compare with the page on screen.
      const from = last.current ?? window.location.pathname;
      if (url.pathname === from || steppingLooks(from, url.pathname)) return;
      const point =
        event.clientX || event.clientY
          ? { x: event.clientX, y: event.clientY }
          : undefined;
      cover(element, point, point && irisSupported() ? makeGhost() : null);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Layout effect: the cover is in place before the new page first paints.
  useLayoutEffect(() => {
    const previous = last.current;
    last.current = pathname;
    const skip = skipNext;
    skipNext = false;
    const element = panel.current;
    if (!element || previous === null || previous === pathname)
      return undefined;
    if (
      steppingLooks(previous, pathname) ||
      skip ||
      reduced() ||
      typeof element.animate !== "function"
    ) {
      uncover(element);
      return undefined;
    }
    if (element.dataset.state !== "cover") cover(element);
    // The new page's visible content rises into place as the panel lifts.
    markPageEnter();
    return liftWhenReady(element);
  }, [pathname]);

  return (
    <div ref={panel} className="curtain" data-state="idle" aria-hidden="true">
      <span className="curtain-hole" />
      <canvas className="curtain-pull" />
      <OrbitLoader />
    </div>
  );
}
