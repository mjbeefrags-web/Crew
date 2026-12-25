/** The black hole, small: a shadow, its ring and the disk across it. Pure CSS
 *  (styles/guide.css), sized by its font. Still until it is pointed at. */
export function HoleMark({ className = "" }: { className?: string }) {
  return (
    <span className={`hole-mark ${className}`} aria-hidden="true">
      <i />
    </span>
  );
}
