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

const OLD = "/images/drops/psychedelic-minds";
const STUDIO = "/images/drops/studio";

/** Distinct world tints, sampled from each print (see the M2 direction). */
const TINTS: Record<string, string> = {
  "mind-01": "#c9ef68",
  "mind-02": "#ff8a3d",
  "mind-03": "#f2a0c4",
  "mind-04": "#83d6ef",
  "mind-05": "#b9a3ff",
};

/**
 * Interim studio set (until the owner's shoot): every supplied colourway
 * photo cut from its wall and set on one paper seamless with the same light
 * and the same hanger-to-hem framing (.claude/studio.py). Not AI: the garment
 * pixels are the supplied photographs. 1200x1500, with 480 and 800 widths.
 */
const studioPhotos = (id: string) => ({
  Black: `${STUDIO}/${id}-black.webp`,
  White: `${STUDIO}/${id}-white.webp`,
  "Deep Red": `${STUDIO}/${id}-deep-red.webp`,
  "Chocolate Brown": `${STUDIO}/${id}-chocolate-brown.webp`,
  "Petrol Blue": `${STUDIO}/${id}-petrol-blue.webp`,
});

const MODELS = "/images/drops/models";

/**
 * Model shots: one colourway per print, worn (AI-generated models; labelled
 * on the product page). The back carries the real print file, set into the
 * photo in place of the generator's misspelled copy (.claude/model-reprint.py),
 * so the print shown is the print sold. 880x1100, with 480 and 800 widths.
 */
export type ModelSet = {
  colour: string;
  back: string;
  /** Front, three-quarter and side, CREW chest mark. */
  fronts: readonly string[];
};

const modelSet = (id: string, colour: string): ModelSet => {
  const file = colour.toLowerCase().replace(/ /g, "-");
  const at = (view: string) => `${MODELS}/${id}-${file}-${view}.webp`;
  return {
    colour,
    back: at("back"),
    fronts: [at("front"), at("three-quarter"), at("side")],
  };
};

const MODEL_SETS: Record<string, ModelSet> = {
  "mind-01": modelSet("mind-01", "Deep Red"),
  "mind-02": modelSet("mind-02", "Petrol Blue"),
  "mind-03": modelSet("mind-03", "White"),
  "mind-04": modelSet("mind-04", "Chocolate Brown"),
  "mind-05": modelSet("mind-05", "Black"),
};

const PHOTOS: Record<string, Record<string, string>> = Object.fromEntries(
  ["mind-01", "mind-02", "mind-03", "mind-04", "mind-05"].map((id) => {
    const model = MODEL_SETS[id];
    const photos: Record<string, string> = studioPhotos(id);
    if (model) photos[model.colour] = model.back;
    return [id, photos];
  }),
);

/** The studio photo of a print in a colour, if that colour was photographed. */
export function studioPhoto(slug: string, colour: string): string {
  const id = slug.slice(0, 7);
  return (studioPhotos(id) as Record<string, string>)[colour] ?? "";
}

/** The same photo small, for choosing a colour (scripts/colour-thumbs.py). */
export const studioThumb = (slug: string, colour: string): string =>
  studioPhoto(slug, colour).replace(/\.webp$/, "-120.webp");

/** The front with the CREW chest mark (supplied in Black only), same studio. */
export const STUDIO_FRONT = `${STUDIO}/front-black.webp`;

const isStudio = (src: string) => src.startsWith(`${STUDIO}/`);
const isModel = (src: string) => src.startsWith(`${MODELS}/`);

/** A studio or model photo at one of its widths (480, 800, or the original:
 *  1200 for the studio set, 880 for the model set). */
export function photoAt(src: string, width: 480 | 800 | 1200): string {
  if ((!isStudio(src) && !isModel(src)) || width === 1200) return src;
  return src.replace(/\.webp$/, `-${width}.webp`);
}

/** srcset for a studio or model photo; undefined for any other image. */
export function photoSrcSet(src: string): string | undefined {
  if (!isStudio(src) && !isModel(src)) return undefined;
  const full = isModel(src) ? 880 : 1200;
  return `${photoAt(src, 480)} 480w, ${photoAt(src, 800)} 800w, ${src} ${full}w`;
}

/** The same photo's AVIF files, for model photos only (ui/Picture.tsx). */
export const photoAvifSet = (src: string): string | undefined =>
  isModel(src) ? photoSrcSet(src)?.replaceAll(".webp", ".avif") : undefined;

/** The model shots for a piece, if it has them. */
export const modelSetFor = (slug?: string | null): ModelSet | undefined =>
  MODEL_SETS[(slug ?? "").replace(/-psychedelic-hoodie$/, "")];

/** Model photos are AI-generated; pages say so wherever one is shown. */
export const isModelPhoto = isModel;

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
 * the colour picker already shows each colourway. The early wall photos (with
 * baked labels and the print hidden behind the hood) and the raw new hoodie
 * shots are replaced by the studio photos of every colour.
 */
export const isGalleryExcluded = (src: string): boolean =>
  src.endsWith("/front-right.webp") ||
  // Shown as its studio version (STUDIO_FRONT).
  src.endsWith("/front-and-chest-mark/front-left.webp") ||
  src.startsWith(`${OLD}/alternate-colorway-views/`) ||
  src.startsWith(`${OLD}/hoodie-product-photos/`) ||
  src.includes("/crew-new-options/hoodies/");
