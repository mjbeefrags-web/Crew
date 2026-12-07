/**
 * About page content that only the owner can supply.
 *
 * Every field is null until the owner writes and approves it. A null field
 * renders nothing: the page never shows invented history, founders, mission
 * statements, production methods or materials. To publish a section, replace
 * its null with the approved text (paragraphs as an array of strings).
 *
 * Tracked in docs/crew-2-redesign-shop-about-contact.md, "Owner content".
 */
export type AboutSection = {
  heading: string;
  paragraphs: readonly string[];
};

export const ABOUT_OWNER_CONTENT: {
  /** How CREW started, and who is behind it. */
  story: AboutSection | null;
  /** How the pieces are made: printing, garment blanks, where. */
  making: AboutSection | null;
  /** What CREW stands for, in the owner's words. */
  belief: AboutSection | null;
} = {
  story: null,
  making: null,
  belief: null,
};
