type BrandMarkProps = {
  inverse?: boolean;
};

/**
 * The supplied CREW mark, built from the two approved logo plates.
 *
 * The dark and lime marks are stacked and cross-faded so the logo breathes
 * between the two colours. A glow expands with the same rhythm while stars
 * orbit the mark and one star travels through it.
 */
export function BrandMark({ inverse = false }: BrandMarkProps) {
  return (
    <span
      className={`brand-mark ${inverse ? "brand-mark-inverse" : ""}`}
      role="img"
      aria-label="Crewww"
    >
      <span className="brand-orbit" aria-hidden="true">
        <i className="brand-star brand-star--one">✦</i>
        <i className="brand-star brand-star--two">✧</i>
        <i className="brand-star brand-star--three">✦</i>
        <i className="brand-star brand-star--through" />
      </span>
      <span className="brand-logo" aria-hidden="true">
        <i className="brand-logo-breath" />
        <img
          className="brand-logo-mark brand-logo-mark--dark"
          src="/images/brand/logo-mark-dark.png"
          alt=""
          width={919}
          height={498}
        />
        <img
          className="brand-logo-mark brand-logo-mark--lime"
          src="/images/brand/logo-mark-lime.png"
          alt=""
          width={1136}
          height={525}
        />
      </span>
    </span>
  );
}
