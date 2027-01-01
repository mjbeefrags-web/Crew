import type { Product } from "../../domain/product";
import { modelSetFor } from "../data/editorial";
import { colourInStock } from "./catalog";

/**
 * Pages open on the colourway the piece was shot on a model in, when it is
 * in stock; then Black (the sharpest studio photography, about 800 px
 * against about 400 px for the other colourways); then the first colour
 * with stock, so a card never opens on an unavailable photo.
 */
const BEST_PHOTOGRAPHED = "Black";

export function leadColour(product: Product): string | undefined {
  const preferred = [modelSetFor(product.slug)?.colour, BEST_PHOTOGRAPHED];
  for (const name of preferred)
    if (
      name &&
      product.colors.some((colour) => colour.name === name) &&
      colourInStock(product, name)
    )
      return name;
  return (
    product.colors.find((colour) => colourInStock(product, colour.name))
      ?.name ??
    product.colors[0]?.name ??
    product.color
  );
}
