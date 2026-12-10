/**
 * Stills of WebGL canvases. A WebGL canvas copies blank once its frame has
 * been shown (the drawing buffer is not kept), so a scene registers a
 * redraw here: calling it and copying the canvas in the same task gets the
 * picture. Used by the page change's copy of the page (shell/PageCurtain).
 */
const redraws = new WeakMap<HTMLCanvasElement, () => void>();

export function registerStill(canvas: HTMLCanvasElement, redraw: () => void) {
  redraws.set(canvas, redraw);
  return () => {
    if (redraws.get(canvas) === redraw) redraws.delete(canvas);
  };
}

/** Draw `source` into `target` as it looks now; false if it can't be read. */
export function copyCanvas(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
): boolean {
  const ctx = target.getContext("2d");
  if (!ctx) return false;
  try {
    redraws.get(source)?.();
    ctx.drawImage(source, 0, 0);
    return true;
  } catch {
    return false;
  }
}
