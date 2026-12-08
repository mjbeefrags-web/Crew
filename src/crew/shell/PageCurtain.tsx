import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { markPageEnter, settlePageEnter } from "../lib/reveal";

/**
 * The page change: you fall into the link and come out of a horizon.
 *
 * - Leaving: the dark swells out of the point you clicked, like a black
 *   hole's shadow opening under the cursor (under the header, so the
 *   navigation never leaves).
 * - Arriving: the dark opens from the centre as an iris whose edge is the
 *   lit photon ring, sweeping out past the corners, while the new page's
 *   content rises into place.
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
const SWELL_MS = 220;
const IRIS_MS = 460;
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
  for (const animation of panel.getAnimations?.() ?? []) animation.cancel();
  panel.dataset.state = "idle";
  delete panel.dataset.loading;
}

/** Panel down, the star after a beat; never down for longer than MAX_WAIT_MS.
 *  With a point (a click), the dark swells out of it. */
function cover(panel: HTMLElement, point?: { x: number; y: number }) {
  for (const animation of panel.getAnimations?.() ?? []) animation.cancel();
  window.clearTimeout(loadingTimer);
  window.clearTimeout(failsafe);
  panel.dataset.state = "cover";
  delete panel.dataset.loading;
  swelling = null;
  if (point) {
    const reach =
      Math.hypot(
        Math.max(point.x, innerWidth - point.x),
        Math.max(point.y, innerHeight - point.y),
      ) + 2;
    const at = `at ${Math.round(point.x)}px ${Math.round(point.y)}px`;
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
      cover(
        element,
        event.clientX || event.clientY
          ? { x: event.clientX, y: event.clientY }
          : undefined,
      );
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
      <span className="star-mark" />
    </div>
  );
}
