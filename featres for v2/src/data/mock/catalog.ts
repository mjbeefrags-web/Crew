import type { Product, ProductCollection } from "../../domain/product";
import { psychedelicProducts } from "../psychedelicProducts";

/**
 * The public catalogue is the psychedelic drop only. Sample hoodies, denim,
 * kids, accessories and other non-psychedelic products have been retired.
 */
export const featuredProducts: readonly Product[] = psychedelicProducts;

export const featuredCollections: readonly ProductCollection[] = [
  {
    id: "collection-01",
    slug: "psychedelic-minds",
    title: "Psychedelic Minds",
    description: "Five worlds. One wardrobe. Full-colour DTG back prints.",
    productIds: psychedelicProducts.map((product) => product.id),
  },
];
