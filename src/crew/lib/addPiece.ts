import type { Product } from "../../domain/product";
import { trackEvent } from "../../lib/insights";
import { useCommerceStore } from "../../state/commerceStore";
import { useCrewUi } from "../state/ui";
import { stockFor, variantFor } from "./catalog";
import { flyToCart, lineKey } from "./flight";

/**
 * Put one of a piece in the cart: the product page and every quick-buy plate
 * use this, so they add, track and animate the same way.
 *
 * Returns why it could not add (no size, sold out), or "" once it has: the
 * line is in the cart, the photo flies to it and the cart opens.
 */
export function addPiece(
  product: Product,
  colour: string | undefined,
  size: string,
  photo: HTMLImageElement | null | undefined,
): "no-size" | "sold-out" | "" {
  if (!size) return "no-size";
  if (stockFor(product, colour, size) === 0) return "sold-out";
  const color = colour ?? product.color;
  const sku = variantFor(product, colour, size)?.sku;
  useCommerceStore
    .getState()
    .addCartLine({ productId: product.id, size, color, quantity: 1, sku });
  trackEvent("add_to_bag", {
    productId: product.id,
    productSlug: product.slug,
    sku,
  });
  flyToCart(photo, lineKey(product.id, color, size));
  useCrewUi.getState().openCart();
  return "";
}
