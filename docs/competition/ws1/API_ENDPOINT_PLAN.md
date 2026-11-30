# API endpoint plan — Admin Control Center (Workstream 1, Milestone 1)

Existing real endpoints + proposed. `/api/v1/admin`, `/api/admin`. **No change now.** Auth = `admin_user` + RBAC. Consistent errors `{code,message}`. Paged (`page`,`page_size`, `total` should be added for lists; today returns bare lists!). 

## Existing (real)
`GET /api/v1/admin/metrics`, `POST /api/v1/admin/uploads`, `GET /api/v1/admin/ai/tools`, `POST /api/v1/admin/ai/advise`, `GET /api/v1/admin/products`, `GET /api/v1/admin/customers`, `PATCH /api/v1/admin/customers/{id}/status`, `GET /api/v1/admin/orders`, `PATCH /api/v1/admin/orders/{id}/status`, `GET /api/admin/system/status`, `GET /health`, `GET /ready`, `GET /metrics`. Auth existing `/api/...auth...`. 

## Notes / gaps
- Lists return bare arrays, no `total`; add pagination metadata. `page_size` max 500. 
- **Product CRUD incomplete**; inspect `catalog.py`. 
- Refund = `refunded_mock`; only mark when provider confirms. 
- No admin audit endpoints; no content/settings endpoints; no job endpoints (worker not configured). 

## Proposed additions (milestone-gated, NOT built)
**Products** `POST/PATCH/DELETE(archive) /products/{id}`, images, `PATCH variants`, inventory `POST /variants/{id}/stock-adjust`, preview, draft/publish. 
**Orders** `GET /orders/{id}`, search/filter, `POST /orders/{id}/cancel`, `POST /orders/{id}/refund` (provider-confirmed only), fulfillment update. 
**Customers** `GET /customers/{id}`, `GET /customers/{id}/orders`, privacy-limited. 
**Content** `GET/PUT homepage|banners|featured`, SEO, draft/publish. 
**Settings** `GET/PUT store settings` (sensitive protected), feature flags, maintenance. 
**Audit** `GET /audit` filtered. 
**RBAC** `GET/PUT /roles`, `GET/PUT /permissions`. 
**Jobs** `GET /jobs`, `POST /jobs/{id}/retry` (only safe; worker not configured). 
**Rate limit** + CSRF where applicable; IDOR scope checks; no secret exposure.
