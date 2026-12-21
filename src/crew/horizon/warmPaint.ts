/**
 * Chrome compiles a small GPU program the first time it paints each kind of
 * effect (this gradient turned, that blur over an image). A card coming out
 * of the hole used to ask for several at once, mid-flight: a quarter of a
 * second's freeze at the first one. This paints a copy of the first card,
 * too faint to change a pixel, while the page is still settling, so they
 * are ready before the flight needs them.
 */
const FRAMES = 10;

export function warmPaint(host: HTMLElement): () => void {
  const card = host.querySelector<HTMLElement>(".voyage-plate");
  if (!card) return () => {};
  const copy = card.cloneNode(true) as HTMLElement;
  copy.setAttribute("aria-hidden", "true");
  copy.removeAttribute("aria-labelledby");
  copy.inert = true;
  for (const element of copy.querySelectorAll("[id],[name],[for]"))
    for (const name of ["id", "name", "for"]) element.removeAttribute(name);
  copy.classList.add("voyage-plate--warm");
  // The flight writes these on the card itself, hidden until it is out.
  for (const name of ["opacity", "visibility", "pointer-events"])
    copy.style.removeProperty(name);
  const light = copy.querySelector<HTMLElement>(".voyage-plate-light");
  const pops = copy.querySelector<HTMLElement>(".voyage-pops");
  let frame = 0;
  let count = 0;
  const step = () => {
    // Half way out, turning, the light half drained: then at rest.
    const out = count < FRAMES / 2 ? 0.7 : 1;
    copy.style.transform = `scale(${out * 0.3}) rotate(${(1 - out) * 22}deg)`;
    if (light) {
      light.style.transform = "translate3d(0, 0, 0)";
      light.style.opacity = "0.9";
    }
    pops?.style.setProperty("--out", String(out));
    if (count++ < FRAMES) frame = window.requestAnimationFrame(step);
    else copy.remove();
  };
  step();
  host.append(copy);
  return () => {
    window.cancelAnimationFrame(frame);
    copy.remove();
  };
}
