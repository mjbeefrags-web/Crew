import { psychedelicPieces } from "../../data/psychedelic";

/**
 * Editorial layer for the five pieces.
 *
 * Commerce facts (name, price, currency, colours, sizes, stock) always come
 * from the catalogue service. This file only carries what the API has no
 * field for: the world each print belongs to, the line printed on the
 * garment, and which supplied photograph shows which colourway.
 */
export type Editorial = {
  slug: string;
  /** The print's title as it reads on the garment, in display case. */
  title: string;
  world: string;
  /** The line printed under the artwork on the garment itself. */
  line: string;
  artwork: string;
  tint: string;
  /** Supplied photo for each colourway name (as the API names them). */
  photos: Readonly<Record<string, string>>;
};

const NEW = "/images/drops/crew-new-options/hoodies";
const OLD = "/images/drops/psychedelic-minds";

/** Distinct world tints, sampled from each print (see the M2 direction). */
const TINTS: Record<string, string> = {
  "mind-01": "#c9ef68",
  "mind-02": "#ff8a3d",
  "mind-03": "#f2a0c4",
  "mind-04": "#83d6ef",
  "mind-05": "#b9a3ff",
};

const newPhotos = (key: string) => ({
  Black: `${NEW}/${key}-black.webp`,
  White: `${NEW}/${key}-white.webp`,
  "Deep Red": `${NEW}/${key}-deep-red.webp`,
  "Chocolate Brown": `${NEW}/${key}-chocolate-brown.webp`,
  "Petrol Blue": `${NEW}/${key}-petrol-blue.webp`,
});

const oldPhotos = (key: string) => ({
  Black: `${OLD}/hoodie-product-photos/${key}-hoodie.webp`,
  White: `${OLD}/alternate-colorway-views/${key}-view-a.webp`,
  "Deep Red": `${OLD}/alternate-colorway-views/${key}-view-b.webp`,
  "Chocolate Brown": `${OLD}/alternate-colorway-views/${key}-view-c.webp`,
  "Petrol Blue": `${OLD}/alternate-colorway-views/${key}-view-d.webp`,
});

const PHOTOS: Record<string, Record<string, string>> = {
  "mind-01": newPhotos("time-doesnt-exist-here"),
  "mind-02": oldPhotos("02-life-in-scroll"),
  "mind-03": newPhotos("unfinished-evolution"),
  "mind-04": oldPhotos("04-lost-in-the-frequency"),
  "mind-05": newPhotos("too-many-tabs"),
};

/** Title-cases words the source data sets in capitals. */
export function displayCase(value: string): string {
  return value
    .split(" ")
    .map((word) =>
      word.length > 1 && word === word.toUpperCase() && /[A-Z]/.test(word)
        ? word.charAt(0) + word.slice(1).toLowerCase()
        : word,
    )
    .join(" ");
}

const sentence = (value: string) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value;

export const editorials: readonly Editorial[] = psychedelicPieces.map(
  (piece) => ({
    slug: `${piece.id}-psychedelic-hoodie`,
    title: displayCase(piece.name),
    world: displayCase(piece.world.name.replace(/^THE /, "The ")),
    line: sentence(piece.line),
    artwork: piece.artwork,
    tint: TINTS[piece.id] ?? "#fec652",
    photos: PHOTOS[piece.id] ?? {},
  }),
);

export const editorialFor = (slug?: string | null): Editorial | undefined =>
  editorials.find((item) => item.slug === slug);

/** Product name for display: API name, consistent casing. */
export const productTitle = (name: string) => displayCase(name);

/** The garment photo for a colour, falling back to the API image. */
export function photoFor(
  slug: string,
  colour: string | undefined,
  fallback: string,
): string {
  const editorial = editorialFor(slug);
  if (!editorial || !colour) return fallback;
  return editorial.photos[colour] ?? fallback;
}

/**
 * The older Psychedelic Minds photos carry a colour label baked into the
 * bottom-left corner. Pages crop those frames slightly so the label stays out
 * of view; replacement photography removes the need.
 */
export const hasBakedLabel = (src: string): boolean =>
  src.startsWith(`${OLD}/hoodie-product-photos/`) ||
  src.startsWith(`${OLD}/alternate-colorway-views/`) ||
  src.startsWith(`${OLD}/front-and-chest-mark/`);

/**
 * Supplied frames that never go in a product gallery: the four-colour
 * collage and the per-colourway views both carry baked-in colour labels, and
 * the colour picker already shows each colourway.
 */
export const isGalleryExcluded = (src: string): boolean =>
  src.endsWith("/front-right.webp") ||
  src.startsWith(`${OLD}/alternate-colorway-views/`);
