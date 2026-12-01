# WS1-M3 — admin list completeness + social sign-in

Implemented. No deploy, no production change. Not committed yet.

## Admin API

- **Pagination envelope** `{items, total, page, page_size}` on
  `GET /api/v1/admin/products`, `/customers`, `/orders`, `/audit`.
  Replaces the bare arrays that silently capped the owner console at 200 rows.
  `total` comes from a `COUNT(*)` over the same predicates, so it is the real
  match count, not the page length.
- **Order filters** on `GET /api/v1/admin/orders`: repeatable `status`,
  partial `email` (case-insensitive, `autoescape`-safe LIKE), inclusive
  `from_date` / `to_date` in UTC. Unknown statuses and reversed ranges return
  `422` with `{code,message}` (`invalid_order_status`, `invalid_date_range`).
- **`GET /api/v1/admin/orders/{id}`** (new): one order with items and payment
  state, `ORDERS_VIEW` permission, `404 order_not_found`.
- Audit list moves from `limit`/`offset` to `page`/`page_size` with a total.

## Frontend

- `apiAdminService` parses the envelope (tolerant of bare arrays), and gains
  `orders(query)` and `order(id)`; `AdminService` has matching mock
  implementations so demo mode keeps working.
- New `OrderExplorer` on the owner console: state/email/date filters, paging,
  and an inline order detail with line items and totals. It replaces the old
  recent-orders table, which could show nothing older than the first page.
- The dashboard "limitations" line now reports how many of the total orders and
  customers the aggregate cards were computed from.

## Social sign-in

- Provider-agnostic module (`app/core/oauth.py`) for **Google**, **Facebook**
  and **Instagram**; each requires its own client id + secret and only then
  appears at `GET /api/v1/auth/oauth/providers`.
- `GET /api/v1/auth/oauth/{provider}/start` redirects with a signed, 10-minute
  state token bound to an httpOnly `crewww_oauth_state` cookie (SameSite=Lax).
  No server-side state store, so Redis stays optional.
- `GET /api/v1/auth/oauth/{provider}/callback` exchanges the code, reads the
  profile once (tokens are never stored), links or creates the user through
  `social_accounts`, and redirects to `<storefront>/auth/callback`.
- Because the storefront and API are on different sites in production, the
  callback hands over a **90-second single-use code** instead of relying on the
  SameSite=Strict refresh cookie. `POST /api/v1/auth/oauth/exchange` revokes the
  callback session and issues the real one, so a replay finds nothing.
- Accounts match on the provider's verified email. Instagram Login returns no
  email (and only serves professional accounts), so those accounts use a
  reserved `@instagram.invalid` address.
- New `social_accounts` table (migration `b2c3d4e5f6a7`, additive/reversible;
  unique on `provider,subject`). Audit event: `auth.oauth_login` (provider only,
  no tokens, no email).

## Tests

- `backend/tests/test_admin_pagination.py`: envelope shape and totals for all
  four lists, page 2, status (single + repeated), email, date window, invalid
  status/range, order detail + 404 + role denial, audit total growth.
- `backend/tests/test_oauth.py`: provider registry, redirect URI building,
  authorize URL, state round-trip/tamper/wrong-provider, identity mapping,
  placeholder email, empty providers endpoint, unconfigured 404, configured
  start + fail-closed callback, exchange code round-trip, bad code, single use.
- `backend/tests/test_rbac.py` updated for the audit envelope.

Results: **84 passed, 6 skipped**; `ruff check` clean; migration applies
(`alembic heads` = `b2c3d4e5f6a7`). Frontend: typecheck, Vitest (35), Prettier
and the production build pass.

## Lint gate

`npx eslint src` had been exiting immediately: typescript-eslint 8.x refuses
TypeScript 7 (`tsconfig` typechecks with TS 7). Fixed by installing the
`typescript6` npm alias and preloading `scripts/eslint-ts6.cjs`, which maps
`require("typescript")` (and its subpaths) to the TS 6 API for ESLint only —
`tsc` is untouched. The config now uses the typescript-eslint plugin so
`@typescript-eslint/no-unused-vars` replaces the type-blind core rule, and
`no-undef` is off for TS (it does not understand the React namespace or
Buffer). `npm run lint:eslint` now lints all 111 files cleanly.

## Remaining limitations

- No real provider keys were available, so no live Google/Facebook/Instagram
  round trip was executed; token exchange and profile parsing are covered by
  unit tests and the route tests stop before any network call.
- Instagram is structurally supported but only works for professional accounts.
- Audit list still has no `action`/`actor` filters or retention policy.
- Admin orders/inventory completeness continues in WS1-M4 (product editing UI,
  variant-level stock, publish/draft controls).
