import type { MouseEvent } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { skipNextCurtain } from "../shell/PageCurtain";

/**
 * Card-to-product morph. A plain click on a product card or plate turns the
 * card's photo into the product page's main photo with a View Transition.
 *
 * The storefront uses React Router's declarative <BrowserRouter>, where the
 * built-in `viewTransition` prop is not available, so this does the same job
 * by hand:
 *
 * - the clicked photo (`data-morph-source`) is named just before the old view
 *   is captured, and the product page's photo (`data-morph-target`) is named
 *   just before the new view is captured; names are never left on the page,
 *   so two elements can never share one;
 * - nothing happens for modified clicks, browsers without View Transitions,
 *   or people who ask for reduced motion: the link then navigates normally.
 */
const NAME = "crew-photo";
const WAIT_MS = 450;

let pageChunk: Promise<unknown> | undefined;
/** Start loading the product page's code before the click lands. */
export function preloadProductPage() {
  pageChunk ??= import("../pages/Product");
  return pageChunk;
}

function waitForTarget(): Promise<HTMLElement | null> {
  const started = performance.now();
  return new Promise((resolve) => {
    const look = () => {
      const target = document.querySelector<HTMLElement>("[data-morph-target]");
      const image = target?.querySelector("img") ?? null;
      if (target && (!image || image.complete)) return resolve(target);
      // Rendering is paused during the update, so poll with timers, not rAF.
      if (performance.now() - started > WAIT_MS) return resolve(target);
      window.setTimeout(look, 16);
    };
    look();
  });
}

const plainClick = (event: MouseEvent<HTMLElement>) =>
  event.button === 0 &&
  !event.defaultPrevented &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

export function useMorphLink() {
  const navigate = useNavigate();
  return (
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
    state?: unknown,
  ) => {
    if (
      !plainClick(event) ||
      typeof document.startViewTransition !== "function"
    )
      return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scope = event.currentTarget.closest("article") ?? event.currentTarget;
    const source = scope.querySelector<HTMLElement>("[data-morph-source]");
    if (!source) return;

    event.preventDefault();
    skipNextCurtain(); // the photo morph is this page change
    source.style.viewTransitionName = NAME;
    let target: HTMLElement | null = null;
    const transition = document.startViewTransition(async () => {
      source.style.viewTransitionName = "";
      flushSync(() => navigate(href, { state }));
      window.scrollTo({ top: 0, behavior: "auto" });
      target = await waitForTarget();
      if (target) target.style.viewTransitionName = NAME;
    });
    void transition.finished.finally(() => {
      source.style.viewTransitionName = "";
      if (target) target.style.viewTransitionName = "";
    });
  };
}
