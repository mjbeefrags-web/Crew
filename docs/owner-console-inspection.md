# Owner console: inspection and plan

Date: 2026-12-23. Covers `src/crew/admin/`, its services, and the admin API in `backend/app/api/`.

The console works and its numbers mostly come from real orders. Three things hold it back:

1. Several figures are wrong or misleading.
2. It uses about half of what the API can already do.
3. It looks like a generic dark dashboard rather than CREW.

## 1. What is there today

| Section | Address | What it does |
| --- | --- | --- |
| Overview | `/admin` | Revenue, seven figures, trend, best sellers, order states, tips, recent orders |
| Orders | `/admin/orders` | Filter, open, move forward, cancel, record cash, export |
| Products & stock | `/admin/products` | Low stock list, add a piece, remove a piece |
| Customers & demand | `/admin/audience` | Visits, cart adds, sizes, colours, searches, top customers |
| Growth model | `/admin/growth` | Server figures with formulas, AI advisor |
| System | `/admin/system` | Database, Redis, payment, email, worker |

Access is checked twice: the page hides itself from non-admin roles, and the API enforces the role on every request. The API is the authority.

## 2. Design system

The tokens are in `src/crew/crew.css` and the rules in `docs/brand-guidelines.md`. The console ignored most of them.

| Rule | Old console | New console |
| --- | --- | --- |
| Two surfaces, hairlines, no cards with shadows | Translucent panels with blur | `--space` and `--space-2`, `--star-line` |
| Yellow only for "act here" or "you are here" | Labels, charts, logo ring, card edges | Main button, current section, focus ring, chosen tab |
| No decorative gradients, no new accent hues | Gradient title, five chart colours | One violet for data |
| Corners 4, 6, 8 px | Up to 22 px | Tokens |
| Sentence case, no small label above titles | Capitals and gold italic labels everywhere | Removed |
| No monospace | Order numbers and SKUs | Nutmeg with tabular figures |
| Retroovy Vibes for the page's `h1` only | Also used for revenue | `h1` only |

**Chart colour.** The five old colours failed the colour-vision check: the closest neighbours were 4.7 apart for red-weak vision and 10.1 for normal vision, and the minimum is 15. The new charts use one violet, `#9d72f2`, which passes on `#120d1b`. No chart needs a second hue, so nothing depends on telling colours apart.

## 3. Parts to reuse

- `useDialogFocus`: keeps focus inside a drawer, closes on Escape, returns focus.
- `formatMoneyMinor`, `formatPercent`, `displayName`.
- `editorial.ts`: artwork and photos for each piece and colour.
- `apiClient.ts`: session refresh and readable errors.
- `hasAdminPermission`: the role map, a copy of the one in `backend/app/core/rbac.py`.
- `computeAdminMetrics`: tested sums, kept and corrected.

## 4. Faults found

### Wrong numbers

1. **Cash to collect** counts every order whose payment is not `"paid"`. The API never sends that word, so every live order counts. Paid is `succeeded` or `collected`.
2. **Newsletter, saved pieces and carts** show 0 with the live API. The zeros are written into `apiAdminService.load()`.
3. **90 days** shows visitor data for 30 days, because the request always asks for 30.
4. **Totals** use the newest 200 orders only.
5. **Revenue per drop** is added again for every cart add, so it multiplies.
6. **"Revenue" in the looked-at table** includes cancelled and unpaid orders, because the API sums every order. It is the value ordered.
7. **Tips** quote an EGP 100 free-delivery threshold. That is not a confirmed rule.
8. **The revenue line** stops a few days short of today, and chart text is squashed on phones.

### Broken or risky actions

9. **Staff roles get a broken console.** Loading asks for orders, products and customers together. If one is refused, nothing shows. This affects operations, support and content managers.
10. **No confirmation** on cancelling an order (it restocks and emails the customer) or on removing a piece.
11. **Order rows** open by mouse only.
12. **Adding a piece** publishes it at once, always in Black, in sizes XS to XL (the shop sells S to XL), under the retired "CREWWW" name.
13. **The CSV export** passes on cells that a spreadsheet would run as a formula.

### Hard to use

14. On a phone the overview is 3,713 px tall and the orders table is cut off.
15. There is no search across the store, and no link to a single order.
16. Nothing says what needs doing today.

## 5. API features with no screen

| Feature | Endpoint |
| --- | --- |
| Edit a piece | `PATCH /admin/products/{id}` |
| Adjust stock, with a reason | `POST /admin/inventory/{variant}/adjust` |
| Contact messages | `GET /admin/messages` |
| Newsletter list | `GET /admin/newsletter` |
| Activity log | `GET /admin/audit` |
| Close or reopen an account | `PATCH /admin/customers/{id}/status` |
| Change a role | `PATCH /admin/customers/{id}/role` |
| New category or collection | `POST /admin/categories`, `POST /admin/collections` |

Contact messages matter most: customers can write to the shop, and nobody can read it in the console.

## 6. What the API cannot do yet

The new console says so where it matters, and does not imitate these.

| Gap | Effect |
| --- | --- |
| The admin product list omits status and "featured" | The console works out "on sale" and "featured" from the public shop lists. Draft and archived look the same |
| Orders omit the customer's name | A name shows only when the email has an account |
| Customers omit the date they joined | No sign-up date or growth chart |
| No search by order number, no sorting | Search is by email or phone. An order number is found only among orders already loaded |
| No order notes | Not offered |
| No returns | Not offered. Cancellations are shown instead |
| No stored notifications | The bell is worked out from orders, messages and stock. "Seen" is kept in the browser |
| Banner, announcement, homepage and drop copy are in the code | The Storefront section lists what can be changed and what cannot |
| No way to send an order to Bosta again, and Bosta is missing from system status | Shipping shows which orders have no tracking number |
| Category and sale price cannot be edited | Shown, not editable |
| No cost per piece | Margin uses an assumed 45% cost and is labelled as such |

## 7. The new console

**Idea:** backstage. Same night as the shop, house lights down, and light only where someone has to act.

**The one signature:** an order's progress is drawn as a phase of the moon, from new (placed) to full (delivered). It is a real sequence, it reads without colour, and it belongs to CREW's sky.

| Group | Sections |
| --- | --- |
| | Command center |
| Selling | Orders, Shipping, Inbox |
| The shop | Products, Inventory, Storefront |
| Insight | Customers, Analytics |
| | Settings (team, activity, system) |

- **Frame:** sidebar that folds, top bar with the path, search (Ctrl+K), alerts and profile. On phones, a bottom bar.
- **Old addresses:** `/admin/audience`, `/admin/growth` and `/admin/system` forward to their new places.
- **Shared parts:** drawer, dialog, confirm step, toast, status mark, empty state, loading shapes, and tables that become cards on phones.
- **Loading:** each block loads on its own and only if the role allows it, so one refusal never blanks the page.
- **Demo mode:** changes made in the demo last until the page is reloaded, so every control can be tried.

## 8. Order of work

1. Inspection (this document)
2. Data layer and design foundation
3. Frame
4. Command center
5. Orders, shipping, inbox, products, inventory, storefront, customers
6. Analytics and settings
7. Polish: phones, keyboard, empty and error states
8. Checks: types, lint, unit tests, build, browser tests, demo and API at four sizes
