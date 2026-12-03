import { SacredSigil } from "./SacredSigil";

/**
 * Sacred geometry section for v2.
 *
 * "Staring at another world you don't understand." Full-bleed, slow, layered
 * sigils + ring; calm body, complex art. Decorative (`aria-hidden`), reduced
 * motion safe. Does not explain itself.
 */
export function V2SacredGeometry() {
  return (
    <section className="v2-geometry" id="geometry" aria-hidden="true">
      <div className="v2-geometry-layer v2-geometry-layer--a">
        <SacredSigil variant="iris" />
      </div>
      <div className="v2-geometry-layer v2-geometry-layer--b">
        <SacredSigil variant="curtain" />
      </div>
      <div className="v2-geometry-layer v2-geometry-layer--c">
        <SacredSigil variant="iris" />
      </div>
      {/* SVG instead of SacredRing's canvas: /v2 stays canvas-free. */}
      <div className="v2-geometry-ring">
        <SacredSigil variant="curtain" />
      </div>
    </section>
  );
}
