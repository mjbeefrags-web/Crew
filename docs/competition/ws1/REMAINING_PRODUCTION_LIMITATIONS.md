# Remaining production limitations (Workstream 1, Milestone 1)

**Status: Milestone-1 snapshot.** The RBAC, audit-log and list-pagination items below are done (WS1-M2/M3); payment, backup restore, MFA, email/shipping and uploads are still open.

Not production-ready claim. No change/deploy. 

## Critical
- **Mock payment**, no real PSP verification, no real refund; `payment_mode=mock`,`refunded_mock`. Reconcile **cash-only Egypt** if actual. Label **demo** otherwise. 
- **No tested backup restore.** 
## High
- No **RBAC** (single admin), no **admin audit log**, no **MFA**, CSRF/IDOR not fully verified, secrets defaults (`GRAFANA change-me`, local PG), no real **email/shipping**, local **uploads**, durable storage not set. 
## Medium
- ~~`npx eslint src` fails (`typescript-eslint does not support TS 7.0`)~~ — **fixed in WS1-M3** with the `typescript6` alias + `scripts/eslint-ts6.cjs`; `npm run lint:eslint` is green and CI runs it. `npm run lint` remains Prettier.
- Content/storefront + settings completeness, pagination metadata, list totals, admin pagination, no real-time ops, worker not configured, observability runtime not verified here. 
## Deferred workstreams
WS2 global/perf/a11y/i18n/SEO; WS3 scalability/observability/resilience (though infra largely exists; runtime not re-verified); WS4 competition evidence/demo. 
## Honest scope
This milestone = audit + plan; no claims of implemented RBAC/admin-full/security/production. Real-device perf + prod verification separate. 
