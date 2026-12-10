/** The pull of the black hole on the page's pieces during a page change. */

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export type PullFrame = { offset: number; transform: string; opacity: number };

/**
 * One piece of the page pulled into the hole (or thrown back out of it),
 * as keyframes. `toHole` is the vector from the piece's centre to the hole,
 * px; `seed` makes each piece's tremor its own.
 *
 * Falling in: a tidal tremor builds (a few px, ~20 Hz) while the piece
 * creeps toward the hole; then it falls, as from rest (the distance gone
 * grows like t²), swirling a little round the hole, stretched along the
 * line to it and squeezed across (spaghettified), shrinking, and fading in
 * the last stretch. Coming out: the same, run softly backwards: the piece
 * starts a quarter of the way in, stretched and dim, and settles with a
 * tremor that dies away.
 */
export function pullFrames(
  toHole: { x: number; y: number },
  direction: "in" | "out",
  seed = 0,
  steps = 40,
): PullFrame[] {
  const d = Math.hypot(toHole.x, toHole.y) || 1;
  const ux = toHole.x / d;
  const uy = toHole.y / d;
  const theta = Math.atan2(uy, ux);
  const phase = [seed * 1.7, seed * 2.3 + 1, seed * 0.9 + 2, seed * 3.1 + 3];
  const f = (n: number) => (Math.abs(n) < 5e-4 ? "0" : n.toFixed(3));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    let g: number; // how far in, 0..1
    let tremor: number; // px
    let swirl: number; // radians round the hole
    let opacity: number;
    if (direction === "in") {
      const fall = Math.max(0, (t - 0.28) / 0.72);
      g = 0.06 * smooth(0, 0.3, t) + 0.94 * fall ** 2.2;
      tremor = 5 * smooth(0, 0.22, t) * (1 - smooth(0.45, 0.8, t));
      swirl = ((24 * Math.PI) / 180) * g ** 1.5;
      opacity = 1 - smooth(0.78, 1, t);
    } else {
      const left = (1 - t) ** 3;
      g = 0.25 * left;
      tremor = 4 * smooth(0, 0.12, t) * (1 - t) ** 2;
      swirl = ((-10 * Math.PI) / 180) * left;
      opacity = smooth(0, 0.35, t);
    }
    // Where the piece's centre is, relative to where it rests.
    const r = d * (1 - g);
    const c = Math.cos(swirl);
    const s = Math.sin(swirl);
    const fromHoleX = -ux * r;
    const fromHoleY = -uy * r;
    let x = toHole.x + fromHoleX * c - fromHoleY * s;
    let y = toHole.y + fromHoleX * s + fromHoleY * c;
    const w = 2 * Math.PI * t;
    x +=
      tremor *
      (0.6 * Math.sin(9 * w + phase[0]!) + 0.4 * Math.sin(14 * w + phase[1]!));
    y +=
      tremor *
      (0.6 * Math.sin(10 * w + phase[2]!) + 0.4 * Math.sin(13 * w + phase[3]!));
    const stretch = 0.55 * g * g;
    const size = 1 - 0.85 * g ** 1.6;
    const along = (1 + stretch) * size;
    const across = size / Math.sqrt(1 + stretch);
    const angle = (theta * 180) / Math.PI;
    const spin = (swirl * 0.5 * 180) / Math.PI;
    const last = direction === "out" && i === steps;
    return {
      offset: t,
      transform: last
        ? "none"
        : `translate(${f(x)}px, ${f(y)}px) rotate(${f(angle + spin)}deg) scale(${f(along)}, ${f(across)}) rotate(${f(-angle)}deg)`,
      opacity: Math.min(1, Math.max(0, opacity)),
    };
  });
}

/** What gets pulled: visible, non-inline pieces, outermost first. */
const PIECES =
  "h1, h2, h3, h4, p, img, picture, figure, canvas, video, svg, button, a, label, input, select, li, article, [class*='card'], [class*='plate']";
export function piecesOf(root: HTMLElement) {
  const picked: HTMLElement[] = [];
  for (const element of root.querySelectorAll<HTMLElement>(PIECES)) {
    if (picked.length >= 60) break;
    if (picked.some((outer) => outer.contains(element))) continue;
    const box = element.getBoundingClientRect();
    if (
      box.width < 8 ||
      box.height < 8 ||
      box.bottom < 0 ||
      box.top > innerHeight ||
      box.right < 0 ||
      box.left > innerWidth
    )
      continue;
    if (getComputedStyle(element).display === "inline") continue;
    picked.push(element);
  }
  return picked;
}

/**
 * Pull a page's pieces into the hole, or throw them back out of it, each
 * on its own (lib/pullIn.ts pullFrames): the screen stays whole and still,
 * what is on it trembles in the hole's tide, then is drawn in, nearest
 * first, stretched toward it. Coming out, they ripple out from the centre.
 */
export function pullPieces(
  root: HTMLElement,
  hole: { x: number; y: number },
  direction: "in" | "out",
  duration: number,
  id?: string,
) {
  const far = Math.hypot(innerWidth, innerHeight);
  for (const [index, piece] of piecesOf(root).entries()) {
    const box = piece.getBoundingClientRect();
    const toHole = {
      x: hole.x - (box.left + box.width / 2),
      y: hole.y - (box.top + box.height / 2),
    };
    // The nearer the hole, the sooner it goes (or arrives).
    const delay = Math.round((Math.hypot(toHole.x, toHole.y) / far) * 110);
    piece.style.transformOrigin = "50% 50%";
    piece.animate(pullFrames(toHole, direction, index + 1), {
      id,
      duration: Math.max(160, duration - delay),
      delay,
      easing: "linear",
      fill: direction === "in" ? "both" : "backwards",
    });
  }
}
