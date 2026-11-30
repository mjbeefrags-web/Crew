# Admin permissions matrix — CREWWW (Workstream 1, Milestone 1)

**Proposed; not implemented.** Enforce **backend**; never trust frontend. Roles configurable. `—`=no. `S`=own scope. `A`=approval/self-guard. Current = today's reality.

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
| Audit log view | ✓ | ✓ | — | — | — | **not implemented** |
| Manage admin roles/permissions | ✓ | S | — | — | — | **not implemented** |
| Disable admin | ✓ | S | — | — | — | `is_active` + `cannot_disable_self` |

**Current reality:** single `role=="admin"`; no role hierarchy; no separate permissions; no audit. `admin_user` enforced server-side. 

**Rules:** server-side enforce; least privilege; no self-escalation; no self-disable; sensitive ops audited; no secret reads; no unsafe op controls. 
