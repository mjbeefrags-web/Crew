# CREW 2.0: touch and polish pass

Date: 2026-12-08. Nothing is committed, pushed or deployed.

The skill used was `audit-suite:emil-design-engineering`: its review checklist and its references on touch, forms and animation. The storefront was checked against each item, in code and in the browser on a 375 px touch phone.

## Already right, so left alone

- **Layout shift:** changing numbers (prices, counts, markers) use tabular figures, and no weight changes on hover or selection.
- **Motion:**
  - motion uses transform and opacity only;
  - easing fits the job (ease-out for entering, ease-in-out for movement, `ease` for colour);
  - no `transition: all`;
  - a global reduced-motion switch, plus one per animation.
- **Buttons:** they press in (`scale(0.97)`) and turn off while sending.
- **Icon buttons** all have labels.
- **Inputs:**
  - they are 16 px or larger, so iOS does not zoom;
  - labels are tied to their fields;
  - every form submits with Enter;
  - errors sit next to the field.
- **Dialogs** move focus in and give it back when they close.

## Fixed

| # | Found | Fix |
| --- | --- | --- |
| 1 | About 20 hover effects ran on touch screens, where a tap leaves them stuck (a darker button, an underline, a zoomed orbit photo). They were on buttons, header links, cart lines, footer links, form fields, account links, order rows, size boxes, the search clear button and the world button | They now apply only on devices with a real pointer (`hover: hover` and `pointer: fine`). Keyboard focus keeps its own styles |
| 2 | Small tap targets on phones: header logo 30 px tall; cart quantity buttons 40 px; colour swatches 40 px; Remove, Size guide, Delivery details, Continue shopping, the breadcrumb and "See all five side by side" were 20 to 25 px tall; footer links 25 px tall and stacked 10 px apart | On touch screens, each one now has at least a 44 px target. Text links get an invisible hit area, the swatch's hidden radio grows by 2 px, and the quantity buttons become 44 px. Footer links get vertical padding. The visible layout does not move, except the footer columns on phones, which now have more room between links |
| 3 | The Home chapter dots were 24 px wide on phones | 30 px wide, with the chapter name shortened by one character so the marker still fits at 375 px. 44 px would not fit alongside the count |
| 4 | Double-tap zoom could trigger on controls | `touch-action: manipulation` on links, buttons, fields and labels. The photo viewer's zoom keeps its own setting |
| 5 | Page layers used loose z-index numbers (30, 50, 100, 150, 200, 300, 5) | A named scale in `:root`: `--z-marker`, `--z-buy-bar`, `--z-header`, `--z-dialog`, `--z-toast`, `--z-skip`, `--z-flight` |
| 6 | The contact message box could not be sent from the keyboard (Enter adds a new line there) | Ctrl+Enter or Cmd+Enter sends it. A guard stops a second send while the first is in flight |

The brand guidelines now record the hover rule, the 44 px rule and the z-index scale.

## Verification

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 129 passed (new: Ctrl+Enter sends the contact form) |
| Mock-mode e2e | 42 passed. New: every standalone control on Home, a product page, the cart and the lineup is at least 44 px on a touch phone; a tapped button does not keep its hover colour |
| Build and prerender | passes, 14 routes; entry JS unchanged at 270.0 kB |
| Browser | 375 px touch phone: no target under 44 px apart from the 30 px chapter dots, and no sideways scroll. Desktop: the hover colours still work |

The real-API e2e was not rerun. This pass changes only styles, two class names and the contact form's keyboard shortcut, and none of these touch the API journey.
