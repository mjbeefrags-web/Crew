# Database changes & migration plan (Workstream 1, Milestone 1)

**No migration created/run.** Alembic present; CI migration job. **Review + test restore + rollback.** No destructive change without approval.

## Current schema (real)
`User(id,email,password_hash,role,is_active,email_verified,...)`, `RefreshSession`, `Address`, `Product`,`ProductVariant(sku,size,color,price_minor,stock_quantity)`,`ProductImage`,`Collection`,`Category`, `Cart`,`CartItem`, `Order(idempotency_key UNIQUE,guest_token_hash,email,shipping JSON,currency,*_minor,status,...)`, `OrderItem`, `Payment(provider,provider_reference UNIQUE,status,amount_minor,currency)`, `InventoryReservation`,`InventoryAdjustment(actor_user_id)`, `AnalyticsEvent`. Constraints/indexes present (e.g. `uq_order_idempotency`,`ck_order_total_nonnegative`, FK cascade, `ix_*`, `with_for_update`). 

## Proposed additive migrations (review; not run)
- **RBAC**: `roles`,`permissions`,`role_permissions`,`user_roles`; keep `users.role` for back-compat migrate; don't drop. 
- **Admin audit**: `admin_audit_log(id,actor_user_id,action,resource,resource_id,before,after,ip,created_at)`. 
- **MFA**: `mfa_*` tables/columns (optional). 
- **Content/settings**: `store_settings`,`content_*`,`banners`,`seo`, draft/publish `published_at`. 
- **Payment real PSP** (approval): extend `payments`; never downgrade; provider events `provider_reference` unique. 
- **Uploads** metadata if object storage. 

## Safety
Additive only; reversible downgrades; no data loss; `ALTER TYPE`/CHECK reviewed; backfill; **lock-free where possible**; test on copy; `alembic upgrade/downgrade`; verify `EXPLAIN`; index concurrently; **backup restore test**; rollback doc. No drop without backup. 

## Not verified
Full schema dump; every existing index; data integrity checks; restoration. 
