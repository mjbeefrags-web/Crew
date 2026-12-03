import { PsychedelicDropPage } from "./PsychedelicDropPage";

/**
 * room-to-shop scaffold.
 *
 * Keeps the full immersive room exactly as-is (art, animation, geometry, eyes,
 * sound, loading/transitions, scroll effects) and is meant to be re-pointed at
 * the shop. It does NOT fabricate prices, stock, delivery, COD, reviews, or
 * policies. Use `room-shop-map.ts` to retarget routes, and layer professional
 * shop UI (product/price/size/color/stock/add-to-bag/delivery/returns/size
 * guide/cart/checkout) on top using the app's `catalogService`,
 * `commerceService`, `useCommerceStore`, `formatCurrency`.
 *
 * TODO (other agent):
 *  - repoint drop/room links to `/shop`, `/products/:slug`, `/cart`, `/checkout`
 *  - keep `/drops/psychedelic-minds` available as the immersive world
 *  - add shop hooks; keep `prefers-reduced-motion`; keep one `ExperienceLayer`
 *  - verify no horizontal overflow mobile; run full gate; no deploy w/o approval
 */
export function ShopRoom() {
  return <PsychedelicDropPage />;
}
