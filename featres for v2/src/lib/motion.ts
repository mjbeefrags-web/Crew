/**
 * The reduced-motion preference, read once and kept live.
 *
 * `matchMedia` returns a live MediaQueryList, so caching the list does not
 * cache the answer: `.matches` still updates when the OS setting changes.
 * Several scenes used to build their own query, which meant the same media
 * feature was resolved repeatedly for one decision.
 */

let query: MediaQueryList | null | undefined;

function motionQuery(): MediaQueryList | null {
  if (query === undefined) {
    query =
      typeof window === "undefined" || typeof window.matchMedia !== "function"
        ? null
        : window.matchMedia("(prefers-reduced-motion: reduce)");
  }
  return query;
}

/** True when the visitor asked for less motion. Safe on the server. */
export function prefersReducedMotion(): boolean {
  return motionQuery()?.matches ?? false;
}

/** Subscribe to changes. Returns an unsubscribe function. */
export function onReducedMotionChange(listener: () => void): () => void {
  const list = motionQuery();
  if (!list?.addEventListener) return () => undefined;
  list.addEventListener("change", listener);
  return () => list.removeEventListener("change", listener);
}
