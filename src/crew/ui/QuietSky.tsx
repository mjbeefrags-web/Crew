import { useEffect, useRef } from "react";
import { createStarField } from "../horizon/stars";
import "../styles/sky.css";

/**
 * The shop's stars behind the quiet pages (cart, account, orders, help):
 * painted once per screen size and then left alone. Forms and long reads
 * never sit on something that moves. Decoration only.
 */
export function QuietSky() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return undefined;
    const field = createStarField();
    const paint = () => {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      field.resize(width, height);
      field.draw(context, 0, width / 2, height / 2, 0.01);
    };
    paint();
    if (typeof ResizeObserver === "undefined") return undefined;
    const sizes = new ResizeObserver(paint);
    sizes.observe(canvas);
    return () => sizes.disconnect();
  }, []);
  return (
    <div className="shop-sky shop-sky--quiet" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
