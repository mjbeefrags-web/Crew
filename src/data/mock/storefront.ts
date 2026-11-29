import type { ProductQuery } from "../../domain/service";

export type CatalogRoute = {
  path: string;
  title: string;
  eyebrow: string;
  description: string;
  image: string;
  query: ProductQuery;
  demoNote?: string;
  filters?: readonly (
    "size" | "color" | "collection" | "fit" | "wash" | "price" | "availability"
  )[];
};

/** Denim fit guide retired with the non-psychedelic catalogue. */
export const fits: readonly {
  slug: string;
  title: string;
  description: string;
  image: string;
}[] = [];

const previewNote =
  "Preview collection · imagery, sizing and pricing are sample data while the store is being built.";

/** Only the psychedelic edit remains: a shop and a new-arrivals view. */
export const catalogRoutes: readonly CatalogRoute[] = [
  {
    path: "/shop",
    title: "The full edit",
    eyebrow: "SHOP / ALL PIECES",
    description:
      "Five worlds. One wardrobe. Every piece is a psychedelic drop.",
    image: "/images/drops/crew-new-options/art/time-doesnt-exist-here.webp",
    query: {},
    filters: ["size", "color", "collection", "price", "availability"],
    demoNote: previewNote,
  },
  {
    path: "/new-arrivals",
    title: "Just landed",
    eyebrow: "LATEST / NEW ARRIVALS",
    description: "The five Psychedelic Minds concepts in all colourways.",
    image: "/images/drops/crew-new-options/art/unfinished-evolution.webp",
    query: { newOnly: true },
    filters: ["size", "color", "collection", "price"],
    demoNote: previewNote,
  },
];
