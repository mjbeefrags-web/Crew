/**
 * "Save your horizon": a 4:5 poster of the black hole from one piece's
 * viewpoint, with that piece's world, its line and its photo, to keep or
 * share. Drawn on a canvas in the browser; nothing is uploaded.
 *
 * The sky comes from the flight's own renderer when WebGL is running, or
 * from the still the lighter tiers use. Shared through the system share
 * sheet where it takes files (phones), otherwise downloaded.
 */

export const POSTER = { width: 1080, height: 1350 } as const;

const SPACE = "#0b0812";
const PAPER = "#efe9de";
const STAR_DIM = "rgba(239, 233, 222, 0.72)";
const LOGO = "#fec452";
const SHOUT = '"Retroovy Vibes", "Nutmeg Headline", system-ui, sans-serif';
const TEXT = '"Nutmeg", system-ui, -apple-system, "Segoe UI", sans-serif';

export type PosterPiece = {
  slug: string;
  title: string;
  world: string;
  line: string;
  tint: string;
  /** A same-origin photo of the piece; skipped if it can't be drawn. */
  photo?: string;
};

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    // Only this site's own images: anything else would taint the canvas.
    try {
      if (new URL(src, location.href).origin !== location.origin)
        return resolve(null);
    } catch {
      return resolve(null);
    }
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Cover the box with the image, centred, like object-fit: cover. */
function cover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource & { width: number; height: number },
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(
    image,
    (image.width - sw) / 2,
    (image.height - sh) / 2,
    sw,
    sh,
    x,
    y,
    w,
    h,
  );
}

/** Words onto lines no wider than `width`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** roundRect, which Safari only has since 16. */
function roundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Compose the poster. `sky` is the black hole already drawn at 4:5 (a
 * canvas from the renderer), or the URL of a still to fall back on.
 */
export async function composePoster(
  sky: HTMLCanvasElement | string,
  piece: PosterPiece,
): Promise<Blob | null> {
  const { width, height } = POSTER;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  await Promise.all([
    document.fonts?.load(`96px ${SHOUT}`),
    document.fonts?.load(`36px ${TEXT}`),
  ]).catch(() => undefined);

  ctx.fillStyle = SPACE;
  ctx.fillRect(0, 0, width, height);
  const backdrop = typeof sky === "string" ? await loadImage(sky) : sky;
  if (backdrop) cover(ctx, backdrop, 0, 0, width, height);

  // Ground for the type: the sky sinks into space at the foot.
  const foot = ctx.createLinearGradient(0, height * 0.5, 0, height);
  foot.addColorStop(0, "rgba(11, 8, 18, 0)");
  foot.addColorStop(0.55, "rgba(11, 8, 18, 0.82)");
  foot.addColorStop(1, SPACE);
  ctx.fillStyle = foot;
  ctx.fillRect(0, height * 0.5, width, height * 0.5);

  const margin = 72;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = LOGO;
  ctx.font = `64px ${SHOUT}`;
  ctx.fillText("CREW", margin, margin + 52);

  // The piece's photo, as a small plate at the lower right.
  const photo = piece.photo ? await loadImage(piece.photo) : null;
  const plateW = 300;
  const plateH = 375;
  const plateX = width - margin - plateW;
  const plateY = height - margin - plateH;
  let textRight = width - margin;
  if (photo) {
    ctx.save();
    ctx.beginPath();
    roundedBox(ctx, plateX, plateY, plateW, plateH, 22);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.clip();
    cover(ctx, photo, plateX, plateY, plateW, plateH);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = piece.tint;
    ctx.beginPath();
    roundedBox(ctx, plateX, plateY, plateW, plateH, 22);
    ctx.stroke();
    textRight = plateX - 40;
  }

  // World, line and name, set from the bottom up.
  const textWidth = textRight - margin;
  let y = height - margin;
  ctx.fillStyle = STAR_DIM;
  ctx.font = `30px ${TEXT}`;
  ctx.fillText(piece.title, margin, y);
  y -= 64;
  ctx.fillStyle = PAPER;
  ctx.font = `36px ${TEXT}`;
  const line = wrap(ctx, piece.line, textWidth);
  for (let i = line.length - 1; i >= 0; i -= 1) {
    ctx.fillText(line[i]!, margin, y);
    y -= 48;
  }
  y -= 24;
  ctx.font = `96px ${SHOUT}`;
  const world = wrap(ctx, piece.world, textWidth);
  for (let i = world.length - 1; i >= 0; i -= 1) {
    ctx.fillText(world[i]!, margin, y);
    y -= 100;
  }
  // The print's colour, as a short rule above the world's name.
  ctx.fillStyle = piece.tint;
  ctx.fillRect(margin, y + 30, 72, 6);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92);
    } catch {
      resolve(null);
    }
  });
}

/** Hand the poster to the share sheet, or download it. Resolves to what
 *  happened, for the button's label. */
export async function deliverPoster(
  blob: Blob,
  slug: string,
): Promise<"shared" | "saved" | "cancelled"> {
  const name = `crew-horizon-${slug}.jpg`;
  const file = new File([blob], name, { type: "image/jpeg" });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (coarse && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: "My CREW horizon" });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}
