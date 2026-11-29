# Backend guide

The API is a FastAPI service written in Python 3.12/3.13. It owns products,
variants, users, carts, wishlists, orders, analytics and admin operations.
Plain-language explanations are in [clientpdf.md](clientpdf.md); deployment is
in [devops.md](devops.md).

## Stack

| Concern | Choice |
| --- | --- |
| Framework | FastAPI 0.165, Pydantic 2, pydantic-settings |
| ORM | SQLAlchemy 2 async |
| Database driver | asyncpg (PostgreSQL 17 in Docker, Neon in production); aiosqlite for isolated local work/tests |
| Migrations | Alembic 1.20 (`backend/alembic/`) |
| Cache / throttle | Redis 8 (Upstash in production) |
| Auth | JWT access + refresh tokens, Argon2 password hashing (pwdlib) |
| Serialization | orjson where available; GZip middleware |
| Tests | pytest, pytest-asyncio, Hypothesis, httpx; Ruff for lint |

Layout: `app/main.py` builds the app and mounts routers; `app/core/config.py`
holds settings; `app/api/` holds routers; `app/models.py` and `app/schemas.py`
hold ORM models and Pydantic contracts; `app/db/` owns sessions; `app/seed.py`
is the idempotent demo seed; `tests/` holds the suite.

## Running locally

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

The API listens on `http://127.0.0.1:8000`. Settings read environment
variables plus `.env` and `../.env` (in that order), so a host-only database
URL belongs in `backend/.env`, not the root `.env` used by Compose. Default
database is `sqlite+aiosqlite:///./crewww-dev.db`; production requires a
PostgreSQL URL using the asyncpg driver, a 40+ character `JWT_SECRET`,
`COOKIE_SECURE=true`, Redis with `REDIS_REQUIRED=true`, explicit origins and no
bootstrap admin password.

Checks:

```powershell
ruff check .
pytest -q
```

## Configuration highlights

| Setting | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `local` | `local`, `docker`, `staging` or `production` |
| `DEBUG` | `false` | Debug mode; must be false in production |
| `API_V1_PREFIX` | `/api/v1` | Prefix for most endpoints |
| `DATABASE_URL` | SQLite dev file | Pooled connection for the running API |
| `DATABASE_URL_UNPOOLED` | empty | Direct connection for Alembic DDL |
| `REDIS_URL` / `REDIS_REQUIRED` | empty / false | Shared cache and login throttling |
| `JWT_SECRET` | development placeholder | Signs access and refresh tokens |
| `ACCESS_TOKEN_MINUTES` / `REFRESH_TOKEN_DAYS` | 10 / 14 | Token lifetimes |
| `FRONTEND_ORIGINS` | localhost:5173 + 127.0.0.1:5173 | Exact allowed browser origins for CORS/credentials |
| `COOKIE_SECURE` | false | Secure flag on the refresh cookie |
| `BOOTSTRAP_ADMIN_EMAIL/PASSWORD` | empty | First admin created by the seed |
| `PAYMENT_MODE` / `EMAIL_MODE` | mock / console | Intentionally mocked integrations |
| `AI_PROVIDER` / `AI_MODEL` | local / gpt-4o-mini | Local advisor needs no keys; openai requires URL + key |
| `TRUST_PROXY_HEADERS` | false behind Docker | Use forwarded headers for rate limiting only behind a trusted proxy |
| `ENABLE_METRICS` / `WEB_CONCURRENCY` | 0 / 2 | Optional Prometheus metrics and Uvicorn workers |

`Settings.normalize_asyncpg_url` accepts Neon's `postgres://` / `postgresql://`
strings, converts them to `postgresql+asyncpg://`, maps `sslmode` to `ssl` and
drops unsupported `channel_binding`.

## API endpoints

Base prefix `/api/v1` unless shown otherwise. Admin endpoints require an
authenticated admin user.

### System

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness |
| GET | `/api/ready` | Readiness including Redis/database checks |
| GET | `/api/admin/system/status` | Detailed system status |

### Authentication — `/api/v1/auth`

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/register` | Create an account |
| POST | `/login` | Issue access + refresh tokens |
| POST | `/refresh` | Rotate the refresh token |
| POST | `/session` | Current session from cookies |
| POST | `/logout` | Clear session |
| GET | `/me` | Current user |

### Catalog — `/api/v1`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/products` | Paginated, filterable, sortable product list |
| GET | `/products/featured` | Featured products (currently empty in the live data; the frontend falls back to `/products`) |
| GET | `/products/{slug}` | One product by slug |
| GET | `/categories` | Category list |
| GET | `/collections` | Collection list |

Query parameters for `/products` include `term`, `category`, `collection`,
`size`, `color`, `fit`, `wash`, `min_price`, `max_price`, `available`,
`new_only`, `best_seller`, `sort` (`featured`, `newest`, `popular`,
`price-asc`, `price-desc`, `name`), `page` and `page_size`.

### Commerce — `/api/v1`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/cart` | Current cart with subtotal and currency |
| DELETE | `/cart` | Clear cart |
| POST | `/cart/items` | Add a variant (or product id + size/colour) to the cart |
| PATCH | `/cart/items/{item_id}` | Change quantity |
| DELETE | `/cart/items/{item_id}` | Remove a line |
| GET | `/wishlist` | Saved product ids |
| PUT / DELETE | `/wishlist/{product_id}` | Save / remove a product |
| POST | `/checkout` | Create an order from the cart |
| GET | `/orders`, `/orders/{order_id}` | Order history / one order |
| POST | `/newsletter` | Mock newsletter signup |
| POST | `/contact` | Mock contact form |

Checkout validates stock, enforces a single currency per order, normalises
addresses, records order lines with `unit_price_minor`, calls the mocked
payment provider, clears the cart and optionally POSTs to
`VITE_FULFILLMENT_ENDPOINT` / its backend equivalent.

### Analytics — `/api/v1`

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/analytics/events` | Accept an anonymous event (202) |
| GET | `/admin/analytics/events` | Raw events (admin) |
| GET | `/admin/analytics/live` | Live activity summary |
| GET | `/admin/analytics/products` | Product-level analytics |
| GET | `/admin/analytics/series` | Time series |

Allowed event types: `page_view`, `heartbeat`, `product_view`, `add_to_bag`,
`drop_view`, `drop_colorway`, `drop_add`, `world_destination`, `search`,
`fit_check`, `sound_opt_in`.

### Admin — `/api/v1/admin`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/metrics` | Business metrics over a date range |
| GET | `/products` | Products with inventory detail |
| POST | `/products` | Create product |
| PATCH / DELETE | `/products/{product_id}` | Edit / delete product |
| POST | `/categories`, `/collections` | Create taxonomy records |
| POST | `/inventory/{variant_id}/adjust` | Adjust stock |
| GET | `/customers` | User list |
| PATCH | `/customers/{user_id}/status` | Activate / deactivate user |
| GET | `/orders` | All orders |
| PATCH | `/orders/{order_id}/status` | Change order status |
| GET | `/ai/tools` | Advisor tool list |
| POST | `/ai/advise` | Local or OpenAI-compatible advisor |
| GET | `/uploads` | Upload listing |
| POST | `/uploads` | Upload registration |

## Data model

- **User** — email, hashed password, role, active flag, created date.
- **Category / Collection** — product taxonomy.
- **Product** — slug, name, description, audience, currency (`EGP` in the
  current seed), image and gallery URLs, colours, specifications, fit/wash,
  `featured`, `is_new`, `best_seller`, status.
- **ProductVariant** — SKU, size, colour + hex, `price_minor`,
  `sale_price_minor`, stock quantity. Prices are stored in minor units:
  `90000` means EGP 900.
- **Cart / CartItem** — session or user cart with quantity and unit price.
- **Wishlist** — user id + product id.
- **Order / OrderItem** — status, currency, totals, idempotency key, snapshot
  of product/size/colour/unit price.
- **AnalyticsEvent** — type, created date, product ids and query metadata.

Alembic migrations live in `backend/alembic/`; the seed is idempotent and only
creates missing records. `scripts/sync-from-neon.ps1` maintains a local mirror
of the production database for browsing (never write to it — it is replaced
on every refresh).

## Current seeded catalogue

Five Psychedelic Minds hoodies, each 900 EGP, with five colourways
(White `#eae5d8`, Deep Red `#b05058`, Black `#171719`, Chocolate Brown
`#4b332b`, Petrol Blue `#1d4b56`), sizes S–XL, and one distinct primary image
per design. Product images point at colourway-specific WebP files. Payments
remain mocked and email uses the console sink.

## Redis and caching

Redis is required in Compose and production. It backs shared login throttling,
the catalog cache prefix (`CACHE_PREFIX` in `app/core/cache.py`) and readiness
checks. The seed clears `catalog:*` keys so artwork changes appear immediately.
`GET /api/ready` reports Redis as unavailable or not configured rather than
pretending to be healthy.

## Security and validation

- Production validation rejects weak JWT secrets, non-asyncpg database URLs,
  insecure cookies, missing Redis, debug mode and wildcard CORS origins.
- Admin routes depend on `admin_user`; analytics admin routes repeat that
  dependency.
- CORS accepts exact origins from `FRONTEND_ORIGINS` and allows credentials.
- Forwarded headers are trusted only when `TRUST_PROXY_HEADERS` is explicitly
  enabled behind Nginx or an edge proxy.
- Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, and HSTS in production.
  Auth/admin responses are `no-store`; catalog GETs are
  `public, max-age=60, stale-while-revalidate=300`.
- `X-Request-ID` is echoed and used in structured logs; slow requests
  (≥500 ms) are logged as warnings. FastAPI validation errors return
  `{"detail":[...]}` with 422; domain errors use a sanitised error envelope.
- Admin order transitions are allow-listed:
  `pending_payment→cancelled`, `processing→shipped/cancelled`,
  `shipped→delivered`. Cancelling releases stock and marks mock payments
  refunded; an admin cannot disable their own account.
- Checkout accepts an `Idempotency-Key` header so retried requests cannot
  create duplicate orders. Stock is reserved atomically during checkout.
- Uploads accept `.jpg/.jpeg/.png/.webp` up to 5 MB and are served from
  `/api/uploads`.
- The admin AI advisor (`POST /api/v1/admin/ai/advise`) reads a snapshot of
  KPIs and a local BM25-style corpus; `AI_PROVIDER=openai` can use any
  OpenAI-compatible endpoint and falls back to local on failure. It can advise
  but never changes stock, prices or orders.
- Known gaps to keep in mind: email uniqueness is case-sensitive in the
  current schema, some status columns are unvalidated varchars, refresh
  sessions have no TTL cleanup, and the Neon mirror contains real user/order
  data — do not use it for public demos.
- Uploads and payments/email are intentionally mocked; see the production
  risks notes for the current boundaries.

## Testing and contract work

- `tests/test_contract.py` checks that API payloads match the frontend types
  without hosted services.
- `tests/test_api.py` covers cart lines accepting both UUIDs and slugs.
- `tests/test_performance.py` covers performance-sensitive paths.
- `tests/test_live_communication.py` verifies the deployed boundaries (health,
  catalog, the mind-02 add-to-bag request, CORS and admin login when secrets
  exist). Run it with `LIVE_API_URL` and `FRONTEND_ORIGIN` set.
- Hypothesis is used for property-based checks; pytest-asyncio handles async
  tests.
