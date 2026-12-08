import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False while React hydrates prerendered HTML (and on the server), true
 * otherwise. Data that can arrive before a lazy page hydrates, such as the
 * catalogue, must wait for this, or the first client render differs from
 * the static HTML and React throws the page away to re-render it. On a
 * client-side navigation it is true from the first render.
 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
