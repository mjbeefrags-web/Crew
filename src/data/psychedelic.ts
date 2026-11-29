/**
 * Concept 02 — Psychedelic Minds.
 *
 * Every garment is a concept with its own world. The canonical assets live in
 * public/images/drops/psychedelic-minds and mirror the master set in
 * docs/material/psychedelic-minds. `world` drives the room palette, sigil and
 * language; `artwork` is the true DTG back print; `photo` is the hero garment.
 */
export type PsychedelicWorld = {
  name: string;
  realm: string;
  glyph: string;
  palette: readonly [string, string, string];
};

export type PsychedelicPiece = {
  id: string;
  signal: string;
  name: string;
  line: string;
  lore: string;
  world: PsychedelicWorld;
  artwork: string;
  photo?: string;
  photoApproved?: boolean;
  angles: readonly string[];
  accent: string;
};

const assetRoot = "/images/drops/psychedelic-minds";
const newRoot = "/images/drops/crew-new-options";

/**
 * Small WebP companion generated for every DTG plate. Decorative surfaces
 * (art wall, nav rail, concept panels) use this instead of the 100–140 KB
 * master print, which is only needed on the drop room and PDP.
 */
export const psychedelicThumb = (artwork: string): string =>
  artwork.includes("/print-plates/")
    ? artwork.replace("/print-plates/", "/print-plates/thumbs/")
    : artwork.replace("/art/", "/art/thumbs/");

/** The five supplied colourways of each new CREW concept hoodie. */
export const newConceptColourways = [
  "black",
  "white",
  "deep-red",
  "chocolate-brown",
  "petrol-blue",
] as const;

const newHoodies = (slug: string): readonly string[] =>
  newConceptColourways.map(
    (colour) => `${newRoot}/hoodies/${slug}-${colour}.webp`,
  );

const anglesFor = (slug: string): readonly string[] =>
  ["a", "b", "c", "d"].map(
    (view) => `${assetRoot}/alternate-colorway-views/${slug}-view-${view}.webp`,
  );

export const psychedelicFrontViews = [
  `${assetRoot}/front-and-chest-mark/front-right.webp`,
  `${assetRoot}/front-and-chest-mark/front-left.webp`,
] as const;

export const psychedelicPieces: readonly PsychedelicPiece[] = [
  {
    id: "mind-01",
    signal: "TIME",
    name: "TIME DOESN'T EXIST HERE",
    line: "five minutes in my head, five hours outside.",
    lore: "The hourglass runs both ways. Nothing in it keeps still.",
    world: {
      name: "THE HOURGLASS",
      realm: "where minutes lose their edges",
      glyph: "⌛",
      palette: ["#c9ef68", "#b05058", "#3d7f92"],
    },
    artwork: `${newRoot}/art/time-doesnt-exist-here.webp`,
    photo: `${newRoot}/hoodies/time-doesnt-exist-here-black.webp`,
    photoApproved: true,
    angles: newHoodies("time-doesnt-exist-here"),
    accent: "#c9ef68",
  },
  {
    id: "mind-02",
    signal: "LOOP",
    name: "Life in Scroll",
    line: "A never-ending feed. A life on repeat.",
    lore: "Same gesture, same scroll, next one will be different.",
    world: {
      name: "THE LOOP CORRIDOR",
      realm: "where every scroll returns",
      glyph: "∞",
      palette: ["#f2a0c4", "#5c2b6e", "#e8d7b8"],
    },
    artwork: `${assetRoot}/print-plates/02-life-in-scroll-dtg-back-print.webp`,
    photo: `${assetRoot}/hoodie-product-photos/02-life-in-scroll-hoodie.webp`,
    photoApproved: true,
    angles: anglesFor("02-life-in-scroll"),
    accent: "#f2a0c4",
  },
  {
    id: "mind-03",
    signal: "BECOMING",
    name: "UNFINISHED EVOLUTION",
    line: "still becoming something.",
    lore: "Every version of you is a rough cut. Keep editing.",
    world: {
      name: "THE BECOMING ROOM",
      realm: "where nothing is finished",
      glyph: "⟡",
      palette: ["#f2a0c4", "#b05058", "#3d7f92"],
    },
    artwork: `${newRoot}/art/unfinished-evolution.webp`,
    photo: `${newRoot}/hoodies/unfinished-evolution-black.webp`,
    photoApproved: true,
    angles: newHoodies("unfinished-evolution"),
    accent: "#f2a0c4",
  },
  {
    id: "mind-04",
    signal: "TUNE",
    name: "Lost in the Frequency",
    line: "Reality is loud. Music takes you somewhere else.",
    lore: "Static, signal, and a frequency you can feel.",
    world: {
      name: "THE SIGNAL SEA",
      realm: "where static turns into colour",
      glyph: "≋",
      palette: ["#83d6ef", "#2b1b4d", "#101b2a"],
    },
    artwork: `${assetRoot}/print-plates/04-lost-in-the-frequency-dtg-back-print.webp`,
    photo: `${assetRoot}/hoodie-product-photos/04-lost-in-the-frequency-hoodie.webp`,
    photoApproved: true,
    angles: anglesFor("04-lost-in-the-frequency"),
    accent: "#83d6ef",
  },
  {
    id: "mind-05",
    signal: "OPEN",
    name: "TOO MANY TABS",
    line: "one brain. a hundred unfinished thoughts.",
    lore: "Somewhere in all that noise is the thought you came for.",
    world: {
      name: "THE OPEN TABS",
      realm: "where every thought stays loading",
      glyph: "⊞",
      palette: ["#c9ef68", "#b05058", "#8fd0e6"],
    },
    artwork: `${newRoot}/art/too-many-tabs.webp`,
    photo: `${newRoot}/hoodies/too-many-tabs-black.webp`,
    photoApproved: true,
    angles: newHoodies("too-many-tabs"),
    accent: "#8fd0e6",
  },
];

export const psychedelicMoods = [
  { name: "ACID", a: "#c9ef68", b: "#b05058", c: "#3d7f92" },
  { name: "BLOOM", a: "#f2a0c4", b: "#5c2b6e", c: "#ffd27a" },
  { name: "DEEP", a: "#83d6ef", b: "#2b1b4d", c: "#c9ef68" },
  { name: "EMBER", a: "#ff9d5c", b: "#b05058", c: "#f2d67a" },
] as const;

export const getPsychedelicPiece = (
  id?: string | null,
): PsychedelicPiece | undefined =>
  psychedelicPieces.find((piece) => piece.id === id);

/**
 * Frequencies are rotations of a garment's own world palette, never a generic
 * overlay. Switching pieces therefore changes all three shader colours, not
 * just an accent, so each concept really lives in a different room.
 */
export const frequenciesForPiece = (piece: PsychedelicPiece) =>
  psychedelicMoods.map((mood, index) => ({
    ...mood,
    a: piece.world.palette[index % piece.world.palette.length],
    b: piece.world.palette[(index + 1) % piece.world.palette.length],
    c: piece.world.palette[(index + 2) % piece.world.palette.length],
  }));
