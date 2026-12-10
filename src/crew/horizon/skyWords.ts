/**
 * The words written on the sky behind the black hole.
 *
 * Each row of one texture holds a word set in the shout face, repeated around
 * a full turn. The voyage shader paints a row onto a thin ring of sky directly
 * behind the hole (as seen from the camera), then traces light from it like
 * any star: gravity bends the word into a ring around the shadow, and a
 * second, mirrored copy hugs the photon ring. Nothing is drawn on top of the
 * picture; the lettering is lensed by the same physics as the stars.
 *
 * Rows: the five pieces in voyage order, then CREW for the horizon.
 */

export const WORD_ROWS = 8;
const WIDTH = 2048;
const ROW = 128;

const FACE = '"Retroovy Vibes", "Nutmeg Headline", system-ui, sans-serif';

/** The texture's canvas, or null before the face has loaded or without a DOM. */
export async function paintSkyWords(
  words: readonly string[],
): Promise<HTMLCanvasElement | null> {
  if (typeof document === "undefined") return null;
  try {
    await document.fonts?.load(`96px ${FACE}`);
  } catch {
    // The fallback faces still read; the shout face is a nicety here.
  }
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = ROW * WORD_ROWS;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#fff";
  context.textBaseline = "middle";
  context.textAlign = "left";
  words.slice(0, WORD_ROWS).forEach((word, row) => {
    const text = `${word.toUpperCase()}  ✦  `;
    // As large as the row allows, then repeated to fill the turn exactly, so
    // the seam where the ring closes falls between two repeats.
    let size = 96;
    context.font = `${size}px ${FACE}`;
    let width = context.measureText(text).width;
    const repeats = Math.max(1, Math.floor(WIDTH / width));
    if (repeats === 1 && width > WIDTH) {
      size = Math.floor((size * WIDTH) / width);
      context.font = `${size}px ${FACE}`;
      width = context.measureText(text).width;
    }
    const stretch = WIDTH / (width * repeats);
    context.save();
    context.translate(0, row * ROW + ROW / 2);
    context.scale(stretch, 1);
    for (let index = 0; index < repeats; index += 1)
      context.fillText(text, index * width, 0);
    context.restore();
  });
  return canvas;
}
