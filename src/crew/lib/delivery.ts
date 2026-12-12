/**
 * Delivery quote, mirrored from the backend's checkout
 * (backend/app/api/commerce.py, the `delivery = ...` expression):
 *
 *   standard -> 0 when the subtotal is at least 10000 minor units, else 700
 *
 * The backend remains the authority: the order it returns carries the real
 * delivery_minor and total_minor, and the confirmation page shows those.
 * This mirror only lets the cart and checkout show the same figure before
 * the order is placed. If the backend changes, change this file with it.
 */
// Express delivery was retired from the shop (the API still prices it for
// older clients, but the storefront only offers standard).
export type DeliveryMethod = "standard";

export const STANDARD_MINOR = 700;
export const FREE_STANDARD_FROM_MINOR = 10000;

export function deliveryMinor(
  subtotalMinor: number,
  method: DeliveryMethod,
): number {
  if (subtotalMinor <= 0) return 0;
  void method;
  return subtotalMinor >= FREE_STANDARD_FROM_MINOR ? 0 : STANDARD_MINOR;
}
