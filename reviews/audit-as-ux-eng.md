# UX Audit: CREW storefront, whole customer journey

**Perspective**: UX Engineer
**Date**: 2026-12-08
**Plan**: the live storefront (`src/crew`), real API on a local SQLite database. Screenshots are in `docs/crew-2-screens/audit/`.

## Summary

The browsing half of the journey (Home, Shop, product page, About, Contact) is strong after the last three rounds. The buying half (cart, checkout, confirmation) and the account state are where shoppers lose their bearings:

- no sense of progress;
- the header stops saying where you are;
- the total is hidden at the bottom of a long mobile form;
- the confirmation page ends without saying what happens next.

## User journey map

| Step | What the shopper does | Feedback | State |
| --- | --- | --- | --- |
| 1 | Lands on Home and sees five prints and "Shop the collection" | Clear | OK |
| 2 | Browses the Shop and filters | Count, tokens, URL kept | OK |
| 3 | Opens a piece: gallery, size, add | Drawer opens with the line | OK |
| 4 | Header cart count changes | Number changes silently | WARN |
| 5 | Goes to the cart page | Header shows no current page; no step indicator; empty left column | WARN |
| 6 | Empty cart | One sentence and one button, nothing to look at | WARN |
| 7 | Checkout on a phone | 3,300 px form; total and Place order only at the very end; no way back to the cart near the top | FAIL |
| 8 | Places the order | "Thank you", a 36-character raw reference, Continue shopping | WARN |
| 9 | Wonders what happens next | Nothing says the courier will call, or what to pay | FAIL |
| 10 | Signs in and refreshes | Navbar flashed "LOG IN" before "ACCOUNT"; in preview builds it never changed | FAIL (fixed first) |
| 11 | Register, reset or saved pages | No header item marked as current | WARN |

## Verdict: APPROVE WITH CHANGES

## Critical issues (must fix)

| # | Issue | Step | Impact | Fix |
| --- | --- | --- | --- | --- |
| 1 | Navbar sign-in state wrong after refresh, and in preview builds | 10 | A signed-in shopper is told to log in | One source of truth (the auth store) for both modes; hide the label until the session is known |
| 2 | No progress through buying | 5, 7, 8 | Shoppers can't tell how far they are from done | A three-step indicator on cart, checkout and confirmation: Cart, Details, Placed |
| 3 | Mobile checkout hides the total until the end | 7 | Anxiety about the amount, and scrolling to check it | An "Order summary" disclosure at the top on phones, showing the total |
| 4 | Confirmation has no next steps | 9 | Uncertainty after paying nothing up front | A "What happens next" sequence using only confirmed facts (courier calls the given phone, pay cash on delivery), plus a short reference with Copy |

## Recommendations

| # | Issue | Fix |
| --- | --- | --- |
| 5 | The header loses "you are here" on cart, checkout, auth and saved pages | Mark Cart as current on cart and checkout; mark the account item on login, register, reset, account and saved |
| 6 | Adding to cart changes the count silently | A short bump on the count when it rises (ease-out, about 300 ms, off with reduced motion) |
| 7 | Empty cart is a dead end | Show the pieces of the drop right there |
| 8 | Filled cart page has an empty left column | "The rest of the drop" under the lines, matching the drawer |
| 9 | No way back to the cart from checkout near the top | A "Back to cart" link by the title |

## Nice-to-haves (not done)

| # | Suggestion | Rationale |
| --- | --- | --- |
| 10 | Thumbnails in confirmation lines | Recognition over recall |
| 11 | A shorter Home: five chapters share one layout, 6,800 px on desktop | The owner simplified Home last round, so it is left as approved |

## Interaction consistency

- The steps reuse the drawer, Price and line components.
- The suggestions reuse the drawer's "rest of the drop".
- The disclosure uses native `<details>`, like the product accordions.

## Verdict details

- Discoverability: PASS
- Flow completeness: CONCERNS. Nothing tells the shopper what happens after ordering (critical issue 4).
- Error recovery: PASS. Inline errors and focus on the first error.
- Feedback and status: CONCERNS. Issues 1, 4 and 6.
- Consistency: CONCERNS. Header current state (issue 5).
