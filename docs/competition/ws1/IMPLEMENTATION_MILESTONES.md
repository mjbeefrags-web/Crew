# Implementation milestones — Workstream 1 (stop after each; review)

No production deploy without approval. Each: inspect→implement→tests→compare→document→review. Preserve design/3D. No fake data. 

**WS1-M1 (this milestone):** production-readiness + security audit + admin architecture + permissions + API + DB plan + test plan + backup plan + limitations. **No code. STOP for review.** 
**WS1-M2:** RBAC (roles/permissions, backend enforcement, migration) + **admin audit log** + tests. — **done**, see `WS1_M2_RBAC_AND_AUDIT.md` (merged in `9de7abd`).
**WS1-M3:** admin orders/inventory completeness (search/filter, cancellation+stock, safe statuses, no real refund w/o PSP) + pagination metadata + tests. — **done** (lists/filters/order detail/social sign-in), see `WS1_M3_ADMIN_LISTS_AND_SOCIAL_LOGIN.md`; product editing UI and variant-level stock remain for M4.
**WS1-M4:** product CRUD + draft/publish + durable scanned images + variants/SKU + stock + tests. 
**WS1-M5:** customers (privacy-limited) + account status + tests. 
**WS1-M6:** content/storefront + settings + feature flags + sensitive protection + tests. 
**WS1-M7:** system ops + safe jobs + health + audit view + tests (no unsafe controls). 
**WS1-M8:** admin security hardening (MFA, CSRF, rate limit, session revocation, secrets, scanning) + tests. 
**WS1-M9:** commerce integrity (real PSP **approval** OR clearly **demo/cash-only** reconciliation; inventory idempotency; no fake payment) + tests. 
**WS1-M10:** backup + restore test + migration safety + rollback + recovery doc. 

## Cross-links
WS2 global/perf/a11y/i18n/SEO; WS3 observability/scalability/resilience; WS4 evidence/demo. See program order. 
