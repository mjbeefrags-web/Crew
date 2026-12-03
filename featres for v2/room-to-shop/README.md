# Drops room → shop ("room-to-shop")

Goal: take the **immersive drops room** and turn it into a **shop experience**, keeping every art/animation/style asset; change routing + commerce, not the look.

## Source (original copied here)

- `PsychedelicDropPage.original.tsx`, `PsychedelicDropPage.tsx`
- `src/pages/PsychedelicDropPage.tsx`, `src/scenes/PsychedelicField.tsx`, `src/scenes/lib/stage.ts`, `src/components/DropObjectStage.tsx`, `src/components/ImmersiveHoodieStage.tsx`, `src/components/HoodieViewer.tsx`, `src/components/RinneganPortal.tsx`, `src/data/psychedelic.ts`, `src/data/psychedelicProducts.ts`, `src/styles/drop-object.css`, `src/styles/experience.css`, `src/styles/sacred-geometry.css`, `public/images/drops/psychedelic-minds/*`, `public/images/brand/cosmos/*`.

## What to change (room → shop)

Repoint destinations; don't strip art.

Route `/drops/psychedelic-minds?piece=..&entered=1` → shop `/shop`, product `/products/:slug`, cart. Keep `psychedelicPieces`, `psychedelicProducts`, `psychedelicThumb`, `worldCollections`, `dropColorways`, `piece.artwork`, `piece.photo`, `piece.accent`. Keep `V2Cosmos/V2BlackHole/V2Doors`, `SacredSigil`, `RinneganPortal`, `PsychedelicField`, `DropObjectStage`, `HoodieViewer`, sound, `WorldTransitionOverlay`.

**Add professional shop UI on top of room**: product title/price(EGP-ready, currency-from-backend)/size/color/stock/add-to-bag, delivery + COD honest, size guide, bag, checkout `/cart` `/checkout`, exit `/shop`, "one primary CTA". Reuse `useCommerceStore`, `adminService`, `catalogService`, `commerceService`, `formatCurrency`.

## Loading/transition/scroll

`V2Loading`, `V2WaitingRoom`, `worldTransition`, `ExperienceLayer`, `--xp-*`, reduced motion.

## No invented commerce

Prices/policy/COD/free-delivery unknown → unset. No fake reviews/scarcity.

## Scaffold

`room-to-shop/ShopRoom.tsx` + `room-to-shop/room-shop-map.ts`.
