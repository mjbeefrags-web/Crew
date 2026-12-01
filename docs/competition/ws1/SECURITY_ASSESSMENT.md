# Security assessment — CREWWW (Workstream 1, Milestone 1)

**Status: Milestone-1 snapshot.** RBAC, the admin audit log and admin list hardening have since shipped (`WS1_M2_RBAC_AND_AUDIT.md`, `WS1_M3_ADMIN_LISTS_AND_SOCIAL_LOGIN.md`); the findings below are kept as the original evidence. Re-read the status paragraph in `ADMIN_PERMISSIONS_MATRIX.md` for today's state.

Evidence-based. **Not a full pentest; not certified. No secrets disclosed. No production change.** "Not verified" = not checked here. Standards referenced (OWASP ASVS/Top 10, WCAG etc.) as goals, not claims.

## Strengths (evidence)
- Server-side auth on every admin router (`Depends(admin_user)` + `router dependencies`); **not** relying on frontend role checks. `admin_user` rechecks `is_active` + `role=="admin"`. `current_user` validates JWT `type=access`, `sub`, `iss`, `exp`, rejects inactive. 
- argon2 (`pwdlib.recommended`), `HS256`, `jti`, refresh token random + **sha256 digest** stored, `create_admin` interactive no-echo, min-length admin password.
- `cannot_disable_self`, `invalid_order_transition`, inventory `with_for_update`, order `idempotency_key`, transactions, `total_minor>=0`, reservation constraints, base64+size+ext image checks, consistent error `{code,message}`.
- Pydantic validation; `HTTPException`; CORS `FRONTEND_ORIGINS`; `COOKIE_SECURE`; health doesn't leak. **No secrets in frontend**; `.env.example`. Prometheus `/metrics` on backend (bind local in prod compose — verify).
- CI secrets `ci-only-*`, not real. 

## Vulnerabilities / gaps (honest)
### Critical
- **Mock payment / no real PSP verification** (`MockPaymentProvider` returns `succeeded`, `provider=mock`, `refunded_mock`, `payment_mode=mock`). Not production commerce; label **demo/test**. Reconcile **cash-only Egypt** if that's the actual model. No claim real payment/refund. 
### High
- **No RBAC**; `role` string; only `admin`. Requested Owner/Admin/Operations/ContentManager/Support **not implemented**. Privilege model too coarse. 
- **No admin audit log** table/action log (only `InventoryAdjustment.actor`, order fields). Sensitive admin ops (order status, customer disable, product edit, settings) not recorded. 
- **No MFA** for admin. 
- **CSRF**: API uses **Bearer JWT** (not ambient cookie auth) which reduces CSRF for API calls; but cookie-based flows/refresh must be verified; no explicit CSRF token. Not certified.
- **Admin authorization coverage not exhaustively verified** (every privileged endpoint). Not certified no IDOR. (`user_id` scoping for customer order history should be verified.)
- **Local disk uploads** `uploads/` + `/api/uploads`; not durable/secure/scanned for prod; `directory.mkdir` + write. 
- **Secrets**: `.env` present; `JWT_SECRET` required but strength/rotation not verified; `GRAFANA_ADMIN_PASSWORD` default `change-me-before-exposing`; local `POSTGRES_PASSWORD` defaults; `POSTGRES_USER/PASSWORD` in compose; `render.yaml`/`vercel`. Must not expose; rotate for prod. (Not reading contents.)
### Medium
- **Admin rate limiting** minimal (auth-only `rate_limit`); no per-role throttling on admin actions. 
- **Session revocation**: refresh sessions exist; surfacing/revoking active admin sessions not verified. 
- `email_verified` not shown to enforce; `app.ai.advisor` (`/ai/advise`) input/output + `asyncio.to_thread`, not deeply security-reviewed; **no real email/PSP**; `ANALYTICS` privacy-light but not GDPR reviewed. 
- `content-visibility`/frontend not security. 
### Low / hygiene
- Line-ending noise; `master` diverged; `.env` in working dir (ensure gitignored + not committed — appears so). 

## Not verified
Full endpoint-by-endpoint authz matrix; CSRF runtime; rate-limit config; session rotation/revocation; SQL injection (SQLAlchemy param used; not fuzzed); SSRF (no outbound user URLs seen; AI not verified); secret scanning; `pip`/`npm` audit results; dependency vuln scan; container hardening; Nginx headers; Cloudflare WAF; prod `COOKIE_SECURE`/`SameSite`; backup. 

## Recommendations (milestone-gated, no change now)
RBAC + permission matrix; **admin audit log**; **MFA**; explicit CSRF if any cookie auth; rate limiting; session revocation; durable+scanned object storage; secret scanning + rotation; verify `/metrics` not public; secure headers; dependency + container scanning in CI; backup restore test; real PSP (approval); mark demo otherwise. See `ADMIN_PERMISSIONS_MATRIX.md`, `IMPLEMENTATION_MILESTONES.md`, `AUTOMATED_TEST_PLAN.md`.
