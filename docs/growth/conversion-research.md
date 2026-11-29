# Phone-first shop: conversion research and what we shipped

Research run before the landing-page rebuild (Nov 2026). Sources are listed at
the end. The goal: a visitor who opens the URL on a phone sees hoodies
immediately, browses with small scroll effort, and is handed to the immersive
drop room at the natural end of the catalogue.

## Findings applied

| Finding | Applied here |
| --- | --- |
| Mobile product grids should default to **two columns** for visual products (fashion); single column wastes a screen, three makes images too small. | `.phone-shop-grid` is `repeat(2, minmax(0, 1fr))`; the heavy desktop hero is hidden on phones. |
| Shoppers scan **image → price → name**; price must be visible without a tap. | Price chip pinned on every product image; name and colour swatches directly under it. |
| Colour swatches in the grid let shoppers compare options without leaving the list. | Up to five swatches per card. |
| Tap targets should be at least **44×44 px**; mis-taps are a top mobile abandonment cause. | Whole card is the tap target (≥44 px); the final `ENTER THE ROOM` CTA is 54 px tall. |
| Every scroll step should reward the visitor, but transformations must stay on `transform`/`opacity` to protect frame rate. | Cards get a scroll-driven `--reveal` variable written by one rAF-throttled passive listener; only `translate3d`/`scale`/`opacity` change. |
| Interactive storytelling raises engagement, but the buying path must remain obvious. | A cheap CSS breathing plasma sits behind the grid (transform/opacity only, reduced-motion safe); the room is a single CTA after the last product. |
| Never open an empty catalogue: a failing "featured" flag must not hide the stock. | `apiCatalogService.listFeaturedProducts()` falls back to `GET /api/v1/products` when the featured endpoint returns an empty list. The live site had 0 pieces because the Railway API returns `[]` for `/products/featured` while `/products` has all 5 hoodies. |
| Mobile product pages convert ~1–2%; reduce friction between listing and decision. | Tapping a card opens the existing inspection studio (size, colour, add to bag) rather than a new flow. |

## Still worth testing next

- Star rating + review count on each card (cited as the #2 information need after price).
- Quick-add on the card for returning visitors; keep it below the inspect action so it does not interrupt discovery.
- "Back to top" after two viewport heights and preserved scroll position after inspection (Baymard).
- A/B test the placement of `ENTER THE ROOM`: before the grid vs. after the last card.

## Sources

- https://www.conversionteam.com/ecommerce-product-listing-page-best-practices-maximizing-conversions-for-the-perfect-plp
- https://suplex.design/blog/product-listing-page-best-practices
- https://www.convertcart.com/blog/product-listing-page-examples
- https://baymard.com/blog/product-listing-page-plp-ux
- https://www.abtasty.com/blog/product-listing-page-best-practices
- http://aodr.org/xml/42742/42742.pdf (AHP + eye-tracking study: price, reviews, visuals)
