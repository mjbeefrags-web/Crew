/**
 * Paints what sits behind the black hole: deep space, a seeded starfield and
 * one subject (the CREW mark, or a piece's print) centred on the hole so the
 * lens bends it into an Einstein ring.
 */
export const SPACE = "#0b0812";

export type Backdrop =
  | { kind: "mark" }
  | { kind: "art"; src: string };

const images = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  let pending = images.get(src);
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Could not load ${src}`));
      image.src = src;
    });
    images.set(src, pending);
  }
  return pending;
}

function rand(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export async function paintBackdrop(
  width: number,
  height: number,
  centre: readonly [number, number],
  backdrop: Backdrop,
  subjectAlpha: number,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.round(width));
  canvas.height = Math.max(2, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = SPACE;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Faint violet haze toward the hole: CREW deep purple at depth.
  const cx = centre[0] * canvas.width;
  const cy = centre[1] * canvas.height;
  const haze = ctx.createRadialGradient(
    cx,
    cy,
    0,
    cx,
    cy,
    Math.max(canvas.width, canvas.height) * 0.7,
  );
  haze.addColorStop(0, "rgba(76, 39, 109, 0.55)");
  haze.addColorStop(0.5, "rgba(50, 23, 71, 0.25)");
  haze.addColorStop(1, "rgba(11, 8, 18, 0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const next = rand(4271);
  const area = canvas.width * canvas.height;
  const count = Math.round(Math.min(900, area / 2400));
  for (let index = 0; index < count; index += 1) {
    const size = next() < 0.92 ? 0.6 + next() * 0.9 : 1.4 + next() * 1.3;
    ctx.globalAlpha = 0.25 + next() * 0.65;
    ctx.fillStyle = next() < 0.85 ? "#f2ede4" : "#fec652";
    ctx.fillRect(next() * canvas.width, next() * canvas.height, size, size);
  }
  ctx.globalAlpha = 1;

  try {
    const src =
      backdrop.kind === "mark"
        ? "/images/brand/crew-logo-white.png"
        : backdrop.src;
    const image = await loadImage(src);
    const box =
      backdrop.kind === "mark"
        ? Math.min(canvas.width * 0.62, canvas.height * 1.05)
        : Math.min(canvas.width * 0.5, canvas.height * 0.9);
    const scale =
      backdrop.kind === "mark"
        ? box / image.naturalWidth
        : Math.min(box / image.naturalWidth, box / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    ctx.globalAlpha = subjectAlpha;
    ctx.drawImage(image, cx - w / 2, cy - h / 2, w, h);
    ctx.globalAlpha = 1;
  } catch {
    /* the starfield alone still reads as space */
  }
  return canvas;
}
