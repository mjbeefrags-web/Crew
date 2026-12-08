import { useEffect } from "react";

/**
 * Scroll reveals. Browsing surfaces (sections, chapters, plates, product
 * cards, the footer) rise 16 px and fade in once, the first time they scroll
 * into view. Things that arrive together are staggered a little, so a row of
 * cards reads left to right.
 *
 * Rules that keep it from getting in the way:
 * - Only content below the fold is ever hidden. Anything already on screen
 *   when it appears (including after a page change or a filter) stays put.
 * - Nothing is hidden before this script runs, so prerendered pages, search
 *   engines and people without JavaScript always get the full page.
 * - Forms, the cart, checkout and the order page are never animated.
 * - Each element reveals once; scrolling back up never hides it again.
 * - Off for people who prefer reduced motion.
 */

const TARGETS = [
  ".section-head",
  ".orbit > li",
  ".chapter-art",
  ".chapter-text",
  ".story-inner",
  ".closing > *",
  ".feature",
  ".plates > li",
  ".grid > li",
  ".index-row",
  ".ft-top",
  ".ft-cols nav",
].join(", ");

const STEP_MS = 70;
const MAX_STEPS = 4;
const SETTLE_MS = 1100;

export function useScrollReveal() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const root = document.querySelector<HTMLElement>(".crew");
    if (!root) return undefined;

    const settle = (element: HTMLElement) => {
      // Back to its own transitions (hover etc.) once the reveal is over.
      window.setTimeout(() => {
        if (element.dataset.reveal === "shown") element.dataset.reveal = "done";
      }, SETTLE_MS);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        let step = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const element = entry.target as HTMLElement;
          observer.unobserve(element);
          element.style.setProperty("--reveal-delay", `${Math.min(step, MAX_STEPS) * STEP_MS}ms`);
          step += 1;
          element.dataset.reveal = "shown";
          settle(element);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0 },
    );

    const scan = () => {
      const fold = window.innerHeight;
      for (const element of root.querySelectorAll<HTMLElement>(TARGETS)) {
        if (element.dataset.reveal) continue;
        const box = element.getBoundingClientRect();
        if (box.top < fold || box.height === 0) {
          element.dataset.reveal = "static";
          continue;
        }
        element.dataset.reveal = "pending";
        observer.observe(element);
      }
    };

    let queued = 0;
    const queue = () => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        scan();
      });
    };
    scan();
    const mutations = new MutationObserver(queue);
    mutations.observe(root, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(queued);
      mutations.disconnect();
      observer.disconnect();
      // Never leave anything hidden behind.
      for (const element of root.querySelectorAll<HTMLElement>('[data-reveal="pending"]'))
        element.dataset.reveal = "static";
    };
  }, []);
}
