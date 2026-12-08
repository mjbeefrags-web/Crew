/**
 * Build-time feature flags.
 *
 * Vite inlines `import.meta.env.VITE_FEATURE_*` at build time, so toggling a
 * flag only requires rebuilding the web image with a different value. Defaults
 * are chosen so a plain `npm run dev` keeps the full experience on.
 */
function flag(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === "") return fallback;
  return raw === "1" || raw.toLowerCase() === "true";
}

export const FEATURES = {
  /** Home page "Fall in": the scroll-driven flight around the black hole. */
  voyage: flag(import.meta.env.VITE_FEATURE_VOYAGE, true),
} as const;
