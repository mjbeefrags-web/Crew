import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { markPageEnter, settlePageEnter } from "../lib/reveal";

/**
 * The page change. When the address moves to another page, a panel of space
 * covers the content area (under the header, so the navigation never leaves)
 * and lifts away, its bottom edge lit by the disk's yellow horizon. It is the
 * same motion as the first-visit intro in index.html, so the site opens and
 * turns its pages the same way.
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
const LOADING_AFTER_MS = 160;
const MAX_WAIT_MS = 4000;

let skipNext = false;
/** The next page change already has its own transition (the photo morph). */
export function skipNextCurtain() {
  skipNext = true;
}

const reduced = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const steppingLooks = (from: string, to: string) => from.startsWith("/looks") && to.startsWith("/looks");

let loadingTimer = 0;
let failsafe = 0;

function uncover(panel: HTMLElement) {
  window.clearTimeout(loadingTimer);
  window.clearTimeout(failsafe);
  for (const animation of panel.getAnimations?.() ?? []) animation.cancel();
  panel.dataset.state = "idle";
  delete panel.dataset.loading;
}

/** Panel down, the star after a beat; never down for longer than MAX_WAIT_MS. */
function cover(panel: HTMLElement) {
  for (const animation of panel.getAnimations?.() ?? []) animation.cancel();
  window.clearTimeout(loadingTimer);
  window.clearTimeout(failsafe);
  panel.dataset.state = "cover";
  delete panel.dataset.loading;
  loadingTimer = window.setTimeout(() => {
    panel.dataset.loading = "";
  }, LOADING_AFTER_MS);
  // A background tab pauses frames, and a click may not lead anywhere:
  // never leave the content covered.
  failsafe = window.setTimeout(() => uncover(panel), MAX_WAIT_MS + LIFT_MS);
}

function lift(panel: HTMLElement) {
  window.clearTimeout(loadingTimer);
  const animation = panel.animate(
    [{ transform: "translateY(0)" }, { transform: "translateY(-100%)" }],
    { duration: LIFT_MS, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" },
  );
  animation.finished.then(
    () => {
      uncover(panel);
      settlePageEnter();
    },
    () => undefined, // cancelled by a newer page change
  );
}

/** Lifts once the page is there (no Suspense fallback on screen). */
function liftWhenReady(panel: HTMLElement) {
  const started = performance.now();
  let frame = 0;
  let lifting = false;
  const check = () => {
    if (document.querySelector("main .page-loading") && performance.now() - started < MAX_WAIT_MS) {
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
    const onClick = (event: MouseEvent) => {
      const element = panel.current;
      if (!element || skipNext || reduced() || typeof element.animate !== "function") return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/admin")) return;
      // The router has usually already changed the address; compare with the page on screen.
      const from = last.current ?? window.location.pathname;
      if (url.pathname === from || steppingLooks(from, url.pathname)) return;
      cover(element);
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
    if (!element || previous === null || previous === pathname) return undefined;
    if (steppingLooks(previous, pathname) || skip || reduced() || typeof element.animate !== "function") {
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
