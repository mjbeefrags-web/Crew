# CREW 2.0: brand pass

Date: 2026-12-08. Nothing is committed, pushed or deployed. Screenshots are in `docs/crew-2-screens/brand/`.

The skill used was `ui-ux-pro-max:brand`: its voice framework, consistency checklist, guideline template and logo rules.

The brand's own rules already existed in `docs/crew-2-creative-direction.md` and in the tokens. This pass writes them down as one guideline and checks the site against them. No brand facts were invented.

## New: `docs/brand-guidelines.md`

It covers:

- the palette, with measured contrast;
- the type scale;
- which logo is current and which are retired;
- shape and motion tokens;
- the voice and its vocabulary;
- imagery rules;
- a pre-ship checklist;
- the owner input still missing.

The CSS tokens in `src/crew/crew.css` stay the source of truth for values.

The skill's token sync script (`sync-brand-to-tokens.cjs`) was **not** run. The site already defines its tokens as `:root` variables, and a second set of token files would drift from them.

## What the audit found and what was fixed

| # | Found | Fix |
| --- | --- | --- |
| 1 | The browser tab icon was the white badge on transparent, invisible on light tab bars | Square icons with the white badge on space: 32, 180 (Apple touch), 192, 512, and a 512 maskable, in `public/images/brand/icons/` |
| 2 | The installed-app manifest used a retired wordmark and a presentation board as icons, declared at the wrong sizes | The manifest now uses the new icons at their true sizes |
| 3 | The manifest said "Crewww storefront — graphic fleece…" (retired name and copy), with theme `#321747` while the page used `#0b0812` | Name "CREW", the approved Home description, theme and background `#0b0812` |
| 4 | The header and footer loaded an 800 px, 59 kB PNG logo to show it at 64 to 220 px, with the wrong aspect in its width and height (800 × 460, actually 800 × 473) | A 480 px WebP of the same badge (20 kB), with correct dimensions. The black hole still lenses the full-size PNG |
| 5 | Four colours outside the token set (button hovers, input fill, error panel) | Now the tokens `--disk-hover`, `--ink-hover`, `--field` and `--error-wash`; no stray colours remain in the stylesheet |
| 6 | Last round's SHOP count used disk yellow, but yellow means "act here" or "you are here" | The count is now starlight-dim |
| 7 | Last round's "LOOK 03 / 05" used capitals, but capitals belong only to the main nav | Now "Look 03 / 05" |
| 8 | The header cart was announced as "Cart, 1 item" while every visible word says "piece" | Now "Cart, 1 piece" |

**Checked and consistent, so nothing to change:**

- "CREW" everywhere on the storefront;
- "Log in" and "Create an account" ("sign in" appears only for Google and the like);
- "cart", never "bag";
- "Drop 02";
- "EGP 1,000" from the price component;
- page titles end in "— CREW";
- the reset email says "Reset your CREW password".

## Left alone on purpose

- **"Crewww" in internal names:** cookie names (`crewww_refresh`, `crewww_cart`), logger names, the JWT issuer, storage keys and the API's internal app name. Customers never see them, and renaming the cookies would sign everyone out and empty guest carts.
- **The old v1 layout (`src/app/SiteLayout.tsx`),** which still says "CREWWW". It is used only by the admin console's legacy shell, not by the storefront.
- **Retired logo files** are still in `public/images/brand/`. They are listed as retired in the guidelines rather than deleted, in case the owner wants them for print.

## Verification

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 128 passed (labels updated to "pieces" and "Look") |
| Mock-mode e2e | 40 passed |
| Real-API e2e (local SQLite) | 6 passed |
| Build and prerender | passes, 14 routes; the icons are in every prerendered page |

The local test backend and its database were removed afterwards.

## Needs the owner

- Confirm the oval badge as the one interface logo, and whether the yellow and purple logo files have any interface use.
- The open items listed at the end of `docs/brand-guidelines.md`: About copy, fabric and measurements, contact details, returns window, delivery fees in EGP, email copy, photography.
