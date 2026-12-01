# Admin permissions matrix — CREWWW (Workstream 1, Milestone 1)

**Target matrix; backend enforcement implemented in WS1-M2** (`app/core/rbac.py`, `require_permission`). The `Current` column keeps the M1 wording for most rows — the paragraph below the table records what actually shipped. Roles are code-defined, not edited in a database. `—`=no. `S`=own scope. `A`=approval/self-guard.

| Capability | Owner | Administrator | Operations | ContentManager | Support | **Current** |
|---|---|---|---|---|---|---|
| View dashboard/metrics | ✓ | ✓ | ✓ | S | S | `admin` |
| Manage products (CRUD/visibility/price) | ✓ | ✓ | — | ✓ | — | `admin` (CRUD completeness varies) |
| Manage inventory + adjust stock | ✓ | ✓ | ✓ | — | — | `admin` (`InventoryAdjustment`) |
| Manage collections/categories | ✓ | ✓ | — | ✓ | — | partial |
| View orders | ✓ | ✓ | ✓ | — | ✓ | `admin` |
| Update order status/fulfillment | ✓ | ✓ | ✓ | — | — | `admin` (state machine) |
| Cancel order + release stock | ✓ | ✓ | ✓ | — | — | `admin` |
| Refunds | ✓ (provider-confirmed) | ✓ (provider-confirmed) | — | — | — | `refunded_mock` only |
| View customers (privacy-limited) | ✓ | ✓ | ✓ | — | ✓ | `admin` (`UserOut`, no secrets) |
| Disable customer account | ✓ | ✓ | — | — | S? | `admin` (`cannot_disable_self`) |
| Content/storefront edit + publish | ✓ | ✓ | — | ✓ | — | partial |
| Store settings | ✓ | ✓ | — | — | — | partial/feature flags |
| Sensitive settings | ✓ | S | — | — | — | not granular |
| System operations (safe only) | ✓ | ✓ | ✓ | — | — | `system/status` (`admin`) |
| Background job retry | ✓ | ✓ | ✓ | — | — | worker not configured |
| Audit log view | ✓ | ✓ | ✓ | — | — | implemented (`audit.view`, append-only) |
| Manage admin roles/permissions | ✓ | S | — | — | — | implemented (`roles.manage`, no escalation, last-owner guard) |
| Disable admin | ✓ | S | — | — | — | `is_active` + `cannot_disable_self` |

**Current reality (after WS1-M2/M3):** five admin roles plus `customer`; granular permissions enforced server-side by `require_permission`; append-only audit log with denial records; legacy `role="admin"` maps to Administrator. Still missing: MFA, per-user custom permissions, database-editable roles, audit retention. 

**Rules:** server-side enforce; least privilege; no self-escalation; no self-disable; sensitive ops audited; no secret reads; no unsafe op controls. 
