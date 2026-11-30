# Admin Control Center — architecture (Workstream 1, Milestone 1)

Design. **Not built in this milestone.** Preserve existing admin; extend. Real data only; clearly label unavailable/simulated. 

## Current baseline
Frontend `src/pages/AdminDashboardPage.tsx`, `AdminSystemPage.tsx`, `src/features/admin/*`; backend `backend/app/api/admin.py` (`/api/v1/admin`), `system.py`, `analytics`, `auth`, `models`, `schemas`. Admin gate `admin_user`. Metrics `compute_metrics`. 

## Target sections (map to real backend; don't fake)
1. **Dashboard** revenue/orders (real `Order`/`Payment`; **clearly real vs simulated vs unavailable**; payment mock → not real revenue), order status counts, inventory, low-stock (variant `stock_quantity`), recent activity (`AnalyticsEvent`,`InventoryAdjustment`,audit), health (`/health`,`/ready`,`/system/status`), jobs (worker `not_configured` today), errors. 
2. **Products** CRUD + archive/delete, description, images (`uploads`→durable), variants/size/color/SKU, collections/categories, price/discounts, visibility, stock adjust + audit, preview/draft-publish. (today: `ProductManager` + admin products list; CRUD completeness per `API_ENDPOINT_PLAN`.)
3. **Orders** search/filter, detail, permitted transitions (existing state machine), history, cancellation + stock release, refunds **only if provider confirms** (`refunded_mock` today), fulfillment/shipping, admin-action record. 
4. **Customers** profile, order history, account status, search/filter, **privacy**: no passwords/hashes/tokens/sensitive data. 
5. **Content/storefront** homepage sections, featured, banners, promotions, visibility, config, SEO, draft/publish. (partial today.) 
6. **Store settings** identity, currency(s) (don't hardcode; `Order.currency`; localization plan ws2), shipping, tax, email, feature flags, maintenance, public settings; **sensitive settings protected, never public**. 
7. **System operations** jobs/queue, failed+retry (worker not configured; don't expose unsafe controls), DB/Redis/API health, frontend version/build, errors, **audit log**. 

## Security architecture
**RBAC** Owner/Administrator/Operations/ContentManager/Support, configurable; **backend enforcement every privileged endpoint**; secure auth + session expiration + revocation; rate limiting; CSRF where applicable; validation; **IDOR/privilege-escalation protection**; secure cookie/token; safe password reset/recovery; **admin audit log**. Not trusting frontend. See `ADMIN_PERMISSIONS_MATRIX.md`, `SECURITY_ASSESSMENT.md`. 

## Module boundaries (frontend, clean; reuse ws2 structure)
`src/features/admin/{dashboard,products,orders,customers,content,settings,system}` + shared `admin-api` + `useAdmin...` + types; keep 3D/storefront untouched; no unnecessary abstraction. 

## Backend boundaries
`admin` router split per domain; service layer; transactions; **server-side authz**; schemas; audit. No microservices. 

## Honesty
Real metrics only; label mock/simulated/unavailable; never claim payment/refund without provider; no secret exposure. 
