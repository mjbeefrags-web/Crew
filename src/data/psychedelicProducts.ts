import type { Product } from "../domain/product";
import { dropColorways } from "./drops";
import { psychedelicFrontViews, psychedelicPieces } from "./psychedelic";

/**
 * Canonical commerce records for the five supplied Psychedelic Minds designs.
 * They stay separate from the first-run editorial catalogue so the homepage
 * edit keeps its approved count, but they are shareable product pages and the
 * psychedelic room adds the garment the visitor actually selected.
 */
const sizes = ["S", "M", "L", "XL"] as const;

// Each hoodie opens in a different colourway so the shop grid reads as a set
// of real garments rather than five identical black mockups.
const shopVariants = [
  {
    color: "Deep Red",
    image:
      "/images/drops/crew-new-options/hoodies/time-doesnt-exist-here-deep-red.webp",
  },
  {
    color: "Petrol Blue",
    image:
      "/images/drops/psychedelic-minds/alternate-colorway-views/02-life-in-scroll-view-d.webp",
  },
  {
    color: "White",
    image:
      "/images/drops/crew-new-options/hoodies/unfinished-evolution-white.webp",
  },
  {
    color: "Chocolate Brown",
    image:
      "/images/drops/psychedelic-minds/alternate-colorway-views/04-lost-in-the-frequency-view-c.webp",
  },
  {
    color: "Black",
    image: "/images/drops/crew-new-options/hoodies/too-many-tabs-black.webp",
  },
] as const;

export const psychedelicProducts: readonly Product[] = psychedelicPieces.map(
  (piece, index) => {
    const variant = shopVariants[index % shopVariants.length];
    return {
      id: `${piece.id}-psychedelic-hoodie`,
      slug: `${piece.id}-psychedelic-hoodie`,
      name: `${piece.name} Hoodie`,
      category: "hoodies",
      price: 900,
      currency: "EGP",
      audience: "unisex",
      color: variant.color,
      sizes,
      imageUrl: variant.image,
      isNew: true,
      collection: "CREWWW / PSYCHEDELIC MINDS",
      description: `${piece.line} Full-colour DTG artwork from the supplied concept plate, shown with ${piece.photoApproved ? "approved product photography" : "a concept garment study"}.`,
      available: true,
      bestSeller: false,
      colors: dropColorways,
      galleryUrls: [
        variant.image,
        piece.artwork,
        ...piece.angles,
        ...psychedelicFrontViews,
      ],
      isPreviewData: true,
      specifications: {
        material:
          "Heavyweight cotton fleece (final specification to be confirmed).",
        fit: "Relaxed pullover fit (confirm final measurements with production sample).",
        care: "Care instructions to be confirmed with the final garment.",
        details: `Full-colour DTG back print · ${piece.world.glyph} ${piece.world.name} · chest mark · ribbed cuffs and hem.`,
      },
      variants: dropColorways.flatMap((color, colorIndex) =>
        sizes.map((size, sizeIndex) => ({
          id: `psy-${index + 1}-${colorIndex + 1}-${sizeIndex + 1}`,
          sku: `CREW-PM${index + 1}-${color.name.replace(/\s+/g, "").toUpperCase()}-${size}`,
          size,
          color: color.name,
          colorValue: color.value,
          price: 900,
          stockQuantity:
            index === 4 && colorIndex === 0 && sizeIndex === 0
              ? 0
              : 6 + ((index * 4 + colorIndex * 3 + sizeIndex * 2) % 14),
        })),
      ),
    };
  },
);

export const getPsychedelicProduct = (index: number): Product =>
  psychedelicProducts[index % psychedelicProducts.length];
