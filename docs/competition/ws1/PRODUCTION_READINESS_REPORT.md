# Production-readiness report — CREWWW (Workstream 1, Milestone 1)

**Status: Milestone-1 snapshot.** RBAC, the admin audit log, admin list pagination/filters and social sign-in have since shipped (see `WS1_M2_RBAC_AND_AUDIT.md` and `WS1_M3_ADMIN_LISTS_AND_SOCIAL_LOGIN.md`); MFA, real PSP, tested restore and durable uploads remain open. Findings below are the original evidence, not the current state.

Honest, evidence-based. **No production change, no deploy, no secret disclosure.** Existing admin/security/commerce was **inspected, not rewritten.** Items marked *not verified* lack evidence. No benchmarks invented. This is Milestone 1 output; stop here for review.

## 0. What this milestone is
Audit + plan for **Production readiness + a real Admin Control Center**. No code modified. No live changes. No production deploy without explicit approval. Order per program: this is recommended first; others (global/perf, scalability/observability, competition evidence) follow, one at a time, each stopping for review.

## 1. Verified actual stack (not assumptions)
**Frontend** React + **Vite + TypeScript**; global `src/styles/index.css`; **Zustand**; React Router; **Three.js** (`createStage`/`deviceTier`, adaptive DPR/low-power/reduced-motion/disposal/WebGL fallback); route-split + lazy 3D; prerendered 20 routes; `fetchpriority`. Prettier + `tsc`. (ESLint config exists but `typescript-eslint` currently **does not support TS 7.0** and `npm run lint` uses Prettier, not ESLint ? verified `npx eslint src` fails.) *(Fixed in WS1-M3: `npm run lint:eslint` is green and CI runs it — see `WS1_M3_ADMIN_LISTS_AND_SOCIAL_LOGIN.md`.)* **Not Tailwind** in evidence (brief assumed Tailwind; global CSS is used — verify `package.json`).
**Backend** **FastAPI**, async **SQLAlchemy**, **PostgreSQL + asyncpg**, **Redis**, **Alembic**, `pwdlib` argon2, **PyJWT HS256**, `pydantic-settings`, orjson, Prometheus. Separate API boundary `/api/...`, `/api/v1/admin`, `/api/admin`. **Mock payment provider**; `payment_mode`, `email_mode`. 
**Infra** Docker `Dockerfile`, `compose.yaml`, `compose.prod.yaml`, `compose.observability.yaml`, Nginx, **Cloudflare Workers** (frontend `wrangler`), **Railway** backend, `deploy/monitoring/*`, **Prometheus/Grafana/Loki/...**, CI GitHub Actions (`ci`,`ci-deploy`,`e2e`,`perf`,`release`). `main` source of truth. **Not re-verified every version string here.**
**Repo** `mjbeefrags-web/Crew`. 

## 2. Architecture & data flow (workstream-1 scope)
Browser → CDN(Cloudflare)/Nginx → React (prerendered) → FastAPI → async session → PostgreSQL; Redis cache + readiness; Alembic; **`payments` mock**; emails console/sink; admin UI `src/pages/AdminDashboardPage.tsx`,`AdminSystemPage.tsx`,`src/features/admin/*` → `/api/v1/admin`,`/api/admin`. See `ADMIN_ARCHITECTURE.md`. Full system map for workstream 3.

## 3. What already exists (don't rebuild)
- **Admin API** `backend/app/api/admin.py` `prefix=/api/v1/admin`, `dependencies=[Depends(admin_user)]`: metrics `GET /metrics`, `POST /uploads`, AI `GET /ai/tools`+`POST /ai/advise`, `GET /products` (paged, `selectinload`), `GET /customers` (paged), `PATCH /customers/{id}/status` (self-disable blocked), `GET /orders` (paged), `PATCH /orders/{id}/status` (state machine + stock release + reservation release + `refunded_mock`).
- **Admin UI** `AdminDashboardPage`, `AdminSystemPage`, `ProductManager`, `BusinessMetrics`, `useAdminData`, `useAdminMetrics`, `AiAdvisor`, charts. `docs/client/CREWWW-Admin-Dashboard-Guide.pdf`. 
- **Auth** JWT access (`type=access`,`jti`,`iss`,`exp`, role), refresh `RefreshSession` sha256 digest, argon2, `current_user`/`admin_user`/`optional_user`, `is_active`, `email_verified`, auth rate limiting, `create_admin` CLI, `seed`, `feature flags` (`FEATURES`, `payment_mode`...). 
- **System** `/health`, `/ready` (DB `SELECT 1`+Redis ping, 5s cache), admin `/api/admin/system/status`, `InventoryAdjustment(actor)`, `InventoryReservation`, `AnalyticsEvent`, `Payment`. 
- **Commerce** order `idempotency_key` unique, `guest_token_hash`, inventory reservation `held/committed/released`, `with_for_update`, transactions, `total_minor>=0`, mock payment; **order status transitions**. 
- **Observability** compose + Prometheus/Grafana/Loki/exporters + `/metrics` + health. **Tests** 35 unit + 48 e2e + 37/6 backend + CI migrations. 
- **Backup/recovery** need verify; see `BACKUP_AND_RECOVERY_PLAN.md`.

## 4. Commerce integrity (honest)
Real order creation + inventory reservation + idempotency + mock payment exist. **Payment provider is MOCK; no real card/PSP; `refunded_mock`.** If known, **cash-on-delivery-only + Egypt-only** is a product/business rule and **must be reconciled with `MockPaymentProvider`**; not assumed here. Cancellation restores stock + releases reservation. **Shipping/fulfillment real provider not integrated; email not real; refund workflow = `refunded_mock`.** Mark **demo/test environment** unless real PSP + verification. Don't claim payment/refund occurred without provider confirmation.

## 5. Security summary (see SECURITY_ASSESSMENT.md)
Good baseline. **Gaps for competition-grade admin:** only **2 roles** (`admin` vs `customer`), **no RBAC** (Owner/Admin/Operations/ContentManager/Support), **no MFA**, **no explicit CSRF** (bearer JWT mitigates for API but verify cookie flows), **no admin audit-log table**, limited admin rate limiting, **local `uploads` disk**, no admin session revocation surfacing, no `FORCE`/`CHECK` hardening review. **Not verified** every endpoint has authorization. 

## 6. Data protection & recovery (see BACKUP_AND_RECOVERY_PLAN.md)
No evidence **backup restoration tested**; no documented retention; `.env` present (must not commit secrets; uses `.env.example`; `POSTGRES_PASSWORD` defaults local-only; `JWT_SECRET` required; Grafana `change-me` default!). Environment separation via `APP_ENV`. **Plan + test restore.** 

## 7. Prioritized findings (severity / impact)
**Critical** 
- Payment is **mock**; no real PSP verification → cannot be production commerce. (verify cash-only policy)
- No tested **backup restore**.
**High**
- No **RBAC** (single `admin` role) + no **admin audit log** for sensitive actions.
- No **MFA** for admin.
- **CSRF** posture not verified; admin authorization coverage not exhaustively verified.
- `GRAFANA_ADMIN_PASSWORD: change-me-before-exposing`, local `POSTGRES_PASSWORD`, secrets in `.env` (don't expose; don't commit).
- Local **uploads** disk (not durable/secure for prod).
**Medium**
- Content/storefront management completeness vs requested scope (draft/publish, SEO, banners, feature flags partial); order refunds = `refunded_mock`; shipping not integrated; email not real.
- `content-visibility`/perf + admin perf not re-audited here (workstream 2).
- CSS not "Tailwind" despite brief.
**Low** line-ending noise; legacy `master` diverged; `app.ai` advisor not security-reviewed deeply.

## 8. What this milestone did NOT do
No edits, no migrations, no admin build, no RBAC impl, no PSP, no audit-log impl, no backup test, no deploy, no infra change, no secret reads, **no production approval**. Not claimed "secure/production-ready."

## 9. Recommended next (after review)
Implement **Admin Control Center** milestones in `IMPLEMENTATION_MILESTONES.md`, starting **M1 RBAC + admin audit log**, then orders/inventory completeness, content/settings, ops; keep design; tests; rollback. Real PSP decision is **explicit approval**. See `ADMIN_PERMISSIONS_MATRIX.md`, `API_ENDPOINT_PLAN.md`, `DATABASE_CHANGES_AND_MIGRATION_PLAN.md`, `AUTOMATED_TEST_PLAN.md`, `REMAINING_PRODUCTION_LIMITATIONS.md`.
