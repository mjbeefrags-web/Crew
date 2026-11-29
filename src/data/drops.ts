/**
 * Concept 02 — Psychedelic Minds.
 *
 * Names, lines, print spec and colourways are transcribed from the design
 * team's CREW_Hoodie_Collection.pdf (slides 19–31). The `plate` values point
 * at lossless artwork crops extracted from the odd slides (21/23/25/27/29)
 * under public/images/drops/psychedelic-minds/print-plates; the full-slide
 * WebP exports remain in public/images/drops for the cover and lineup.
 */

export type DropColorway = { name: string; value: string };

export type Drop = {
  id: string;
  slug: string;
  number: string;
  name: string;
  line: string;
  lore: string;
  plate: string;
  artwork: string;
  colorways: DropColorway[];
  signal: string;
};

export const dropColorways: DropColorway[] = [
  { name: "White", value: "#eae5d8" },
  { name: "Deep Red", value: "#b05058" },
  { name: "Black", value: "#171719" },
  { name: "Chocolate Brown", value: "#4b332b" },
  { name: "Petrol Blue", value: "#3d7f92" },
];

export const psychedelicCover =
  "/images/drops/crew-new-options/art/time-doesnt-exist-here.webp";
export const psychedelicLineup =
  "/images/drops/crew-new-options/art/too-many-tabs.webp";
export const crewMark = "/images/brand/logo.png";

export const drops: Drop[] = [
  {
    id: "drop-01",
    slug: "time-doesnt-exist-here",
    number: "01 / 05",
    name: "TIME DOESN'T EXIST HERE",
    line: "five minutes in my head, five hours outside.",
    lore: "The hourglass runs both ways. Full-colour DTG back print with the CREW chest mark.",
    plate: "/images/drops/crew-new-options/art/time-doesnt-exist-here.webp",
    artwork: "/images/drops/crew-new-options/art/time-doesnt-exist-here.webp",
    colorways: dropColorways,
    signal: "TIME",
  },
  {
    id: "drop-02",
    slug: "life-in-scroll",
    number: "02 / 05",
    name: "Life in Scroll",
    line: "A never-ending feed. A life on repeat.",
    lore: "Design two. The loop that never quite ends: same gesture, same scroll, same small promise that the next one will be different. Printed loud on the back, quiet on the chest.",
    plate:
      "/images/drops/psychedelic-minds/print-plates/02-life-in-scroll-dtg-back-print.webp",
    artwork: "/images/drops/drop-24.webp",
    colorways: dropColorways,
    signal: "LOOP",
  },
  {
    id: "drop-03",
    slug: "unfinished-evolution",
    number: "03 / 05",
    name: "UNFINISHED EVOLUTION",
    line: "still becoming something.",
    lore: "Every version of you is a rough cut. Full-colour DTG back print with the standard CREW chest logo.",
    plate: "/images/drops/crew-new-options/art/unfinished-evolution.webp",
    artwork: "/images/drops/crew-new-options/art/unfinished-evolution.webp",
    colorways: dropColorways,
    signal: "BECOMING",
  },
  {
    id: "drop-04",
    slug: "lost-in-the-frequency",
    number: "04 / 05",
    name: "Lost in the Frequency",
    line: "Reality is loud. Music takes you somewhere else.",
    lore: "Tune out to tune in. Static, signal and a frequency that only exists when the volume is high enough. Design four of the psychedelic run.",
    plate:
      "/images/drops/psychedelic-minds/print-plates/04-lost-in-the-frequency-dtg-back-print.webp",
    artwork: "/images/drops/drop-28.webp",
    colorways: dropColorways,
    signal: "TUNE",
  },
  {
    id: "drop-05",
    slug: "too-many-tabs",
    number: "05 / 05",
    name: "TOO MANY TABS",
    line: "one brain. a hundred unfinished thoughts.",
    lore: "The last transmission in the set. A hundred open tabs, one brain, and the one thought you came for somewhere in the noise.",
    plate: "/images/drops/crew-new-options/art/too-many-tabs.webp",
    artwork: "/images/drops/crew-new-options/art/too-many-tabs.webp",
    colorways: dropColorways,
    signal: "OPEN",
  },
];

export const getDrop = (slug: string | undefined): Drop | undefined =>
  drops.find((drop) => drop.slug === slug);
