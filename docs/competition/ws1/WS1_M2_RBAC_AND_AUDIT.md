# WS1-M2 — RBAC + Admin Audit Log

Implemented. **No commit/push/deploy/live changes.** Stop for review.

**Status:** merged in `9de7abd` (`merge ws1 remediation + admin RBAC/audit + ops`).

## Architecture decisions
- **Reuse existing auth** (`current_user`, JWT access + refresh, argon2, `is_active`, `verify_origin`, rate-limit). Not replacing.
- **Deny-by-default backend RBAC**, `src`-server-side; React checks are UX only. `backend/app/core/rbac.py`.
- **Roles:** Owner, Administrator, Operations, Content Manager, Support (+ `customer`). **Legacy `role="admin"` → Administrator** (backward compatible; existing tests). `role` width 20→32.
- **Granular `Permission`s** (products.*, inventory.*, orders.*, customers.*, content.*, settings.*, users.manage, roles.manage, roles.assign_owner, ops.*, system.admin, security.admin, audit.view). Role→permission mapping in code. 
- `require_permission(perm)` FastAPI dep; `admin_user` kept, now `is_admin_role`.
- **No privilege escalation:** can't assign a role whose permission set exceeds your own; can't grant permission you don't possess; can't self-escalate to Owner; Owner-only `roles.assign_owner`; requires `users.manage`+`roles.manage`; nonexistent role rejected; can't grant Owner to self unless Owner. **Last-Owner protection:** final active Owner can't be disabled, demoted. **No self-disable.** 
- **Object-level access:** admin endpoints already scope; customer-facing order/data uses `current_user`; **no new IDOR**; admin operating on a resource requires admin perm (not ownership bypass). Existing `admin_user`. 
- **Append-only audit** `admin_audit_log`. App no edit/delete; read-only `GET /api/v1/admin/audit` requires `audit.view`. 
- **Safe bootstrap:** `create_admin` `--role` + `--force`; `--role owner` for initial Owner; min-12 password; no echo. Default `admin`. 
- **No paid deps; no unnecessary abstraction.**

## Permission matrix
See `ADMIN_PERMISSIONS_MATRIX.md` (updated conceptually). Implemented `ROLE_PERMISSIONS`. Support cannot orders.update/cancel; ContentManager no orders/inventory adjust; Operations no products.create/delete; Administrator all but `roles.assign_owner`; Owner all. Deny default. (No custom per-user permission DB table; role-based + protected.)

## Audit events recorded
`auth.login`, `auth.login_failed`, `authorization.denied`, `role.assign`, `customer.account_status`, `order.status`, `product.create`, `product.update`, `product.archive`, `inventory.adjust`. Fields: actor id+role, action, resource, resource_id, outcome, `request_id` (`X-Request-ID` safe or generated), safe `metadata`, `created_at`. **No passwords/JWTs/refresh/API keys/payment creds/unnecessary PII** (`_scrub` redacts; `email` redacted; depth/size caps). 
**Store-configuration** + **product publishing** distinct events: publish via `product.update` status; **no separate store-settings model yet**; not claiming `store.config` audit. **Customer create/delete** not separate; `customer.account_status`. 

## Database + migration
Additive Alembic `f8a1b2c3d4e5_admin_audit_log` (revises `e7f8a9b0c1d2`, head `f8a1b2c3d4e5`): create `admin_audit_log` + indexes; widen `users.role`→String(32); reversible `downgrade` (drop table; not narrowing role back). **No destructive change; no data loss.** `Base.metadata` kept; model attr `context`→DB col `metadata`. Verified `alembic upgrade head` on sqlite + `alembic heads`. 

## Files changed
**New backend:** `app/core/rbac.py`, `app/core/audit.py`, `alembic/versions/f8a1b2c3d4e5_admin_audit_log.py`, `tests/test_rbac.py`.
**Backend edits:** `app/api/deps.py`, `app/api/admin.py`, `app/api/catalog.py`, `app/api/auth.py`, `app/models.py`, `app/create_admin.py`.
**Frontend:** `src/lib/isAdmin.ts`; `src/app/RequireAdmin.tsx`, `src/app/SiteLayout.tsx`, `src/features/admin/useAdminData.ts`, `src/features/admin/useAdminMetrics.ts`, `src/pages/AdminSystemPage.tsx`, `src/pages/CommercePages.tsx` — admin visible for any admin role; **still not security**; backend authoritative. No payment/inventory/order logic change; no unrelated frontend; no production. 
**Frontend typecheck/unit/Prettier + 48 e2e** green. 
(Note: `ruff format` + Prettier reformatted; e2e regenerated some `docs/visual-checks`; line-ending noise. Not functional.)

## Tests added + results
`backend/tests/test_rbac.py` **27 tests**: role existence; deny-by-default/unknown; legacy admin→administrator; owner superset; **full permission matrix**; no-escalation; role-assign rules; request-id safety; audit scrub; customer 403; role-specific server enforcement; existing admin regression (legacy admin→administrator); role assign + **last-owner** + no-secrets + append-only read + **failed-authorization audit** + no self-escalation. 
**Full backend: 64 passed, 6 skipped** (was 37+6); **ruff clean**; migration applies. Frontend **35 unit + 48 e2e + typecheck + Prettier** green. 

## Security review
Good. **Server-side deny-default.** Residual: no MFA yet; no per-user custom perms; no DB-stored role editing (code-defined sets); CSRF relies on Bearer + `verify_origin` (not re-audited); `GET /audit` no pagination total; audit retention not set; `metadata` scrubbing shallow; **not a full pentest**; `LOGIN` audit added but `register/refresh/logout` not; `store.config` not implemented; "product publishing" not separate from update; **not certified production**. 

## Regression
Existing admin workflows + tests pass; legacy `admin` works; `UserOut` no secrets; payment/inventory/order semantics unchanged (only +audit +perm +cancel-perm check); **no production**. 

## Remaining limitations
No MFA; no dynamic role/permission DB tables; no full IDOR sweep; no audit retention/pagination; no per-user perms; no store-settings; no prod verification; no commit/push/deploy. **WS1-M3 next.**
