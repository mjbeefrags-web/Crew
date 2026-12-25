/** Everywhere the black hole can take you, with something out of the prints
 *  to know each one by (data/things.ts). */
export type Place = { to: string; name: string; note: string; thing: string };

export const PLACES: readonly Place[] = [
  { to: "/", name: "Home", note: "Where the hole is", thing: "beach-house" },
  { to: "/shop", name: "Shop", note: "All five hoodies", thing: "cassette" },
  {
    to: "/looks",
    name: "The lineup",
    note: "The five, side by side",
    thing: "tv-bars",
  },
  { to: "/about", name: "About us", note: "Who CREW is", thing: "dreamer" },
  { to: "/contact", name: "Contact us", note: "Write to us", thing: "bubble" },
  {
    to: "/find-order",
    name: "Find my order",
    note: "See where it is",
    thing: "planet",
  },
];

/** The round trip: each of these pages leads to the next. */
const ROUND = ["/", "/shop", "/looks", "/about", "/contact"] as const;

/** The place a page is, for "you are here". */
export const placeOf = (pathname: string): Place | undefined =>
  PLACES.find(({ to }) =>
    to === "/"
      ? pathname === "/"
      : pathname === to || pathname.startsWith(`${to}/`),
  );

/** Where to go once a page is read; nowhere from the cart, the checkout, an
 *  account or a policy, where people are busy with something. */
export function nextStop(pathname: string): Place | undefined {
  const here = placeOf(pathname);
  const at = ROUND.findIndex((to) => to === here?.to);
  if (at < 0) return undefined;
  const next = ROUND[(at + 1) % ROUND.length];
  return PLACES.find(({ to }) => to === next);
}
