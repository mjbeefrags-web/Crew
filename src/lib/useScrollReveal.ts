import { useEffect } from "react";
import type { RefObject } from "react";
import { useLocation } from "react-router-dom";
import { prefersReducedMotion } from "./motion";

/**
 * Adds `.is-visible` to `[data-reveal]` sections as they scroll into view.
 *
 * The sections themselves live in v1 page components, so whichever shell
 * renders them has to own the observer: `[data-reveal]` starts at
 * `opacity: 0`, and a shell without this hook leaves the whole page invisible
 * (the v2 drops page rendered as an empty dark screen for exactly this reason).
 */
export function useScrollReveal(root: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();

  useEffect(() => {
    const nodes = () =>
      document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-visible)");
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      nodes().forEach((node) => node.classList.add("is-visible"));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );
    const watch = () => nodes().forEach((node) => observer.observe(node));
    watch();
    // Scope mutations to route content and coalesce bursts into one frame.
    // Watching all of document.body re-queried the entire page on every
    // unrelated DOM change (toasts, sound toggle, focus attributes).
    let frame = 0;
    const mutations = new MutationObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(watch);
    });
    const main = root.current;
    if (main) mutations.observe(main, { childList: true, subtree: true });
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      mutations.disconnect();
    };
  }, [pathname, root]);
}
