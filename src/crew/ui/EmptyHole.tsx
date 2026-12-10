/**
 * The empty cart: a small black hole with nothing in orbit. A tilted disk
 * of light turns round the shadow, lensed over its top; a dashed orbit
 * waits for pieces, and a single speck of light drifts in and is pulled
 * under. Pure CSS (crew.css, s33); still for reduced motion.
 */
export function EmptyHole() {
  return (
    <span className="empty-hole" aria-hidden="true">
      <span className="empty-hole-orbit" />
      <span className="empty-hole-disk" />
      <span className="empty-hole-shadow" />
      <span className="empty-hole-lens" />
      <span className="empty-hole-speck" />
    </span>
  );
}
