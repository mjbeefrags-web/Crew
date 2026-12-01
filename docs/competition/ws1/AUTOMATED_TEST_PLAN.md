# Automated test plan (Workstream 1, Milestone 1)

Current (after WS1-M3): **35 unit + 48 e2e + 84/6 backend + CI (incl. PG17+Redis migrations)**. Milestone M1 recorded 37/6 backend; M2 added RBAC/audit tests and M3 added the list/filter/detail and OAuth suites. 

## Add per milestone
**Unit** RBAC permission logic; order state machine; inventory adjust; validation; no secret serialization. 
**Integration** API+DB authz per role; IDOR; order+inventory transaction; idempotency; audit writes; admin forbidden cases; Redis. 
**E2E** admin login; per-role visibility; product create/edit; order status; cancel+restock; customer disable; content; settings; no secret fields; demo labeling. 
**Security** authz matrix; privilege escalation; CSRF; rate limit; no token/password exposure; safe uploads. 
**Commerce** cart→checkout→order; inventory reserve; cancellation; **no fake payment/refund**; mock labeling. 
**A11y/i18n** ws2. **Observability** ws3. **CI** add security/dependency scanning + migration checks + gates. 

Honest: don't claim coverage not present. 
