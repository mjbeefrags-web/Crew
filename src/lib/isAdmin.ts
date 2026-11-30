// Frontend convenience ONLY. Backend always re-enforces authorization.
// Mirrors backend RBAC admin roles + legacy "admin". Not a security check.
export const ADMIN_ROLES = new Set([
  "owner",
  "administrator",
  "operations",
  "content_manager",
  "support",
  "admin", // legacy
]);

export function isAdminRole(role: string | null | undefined): boolean {
  return !!role && ADMIN_ROLES.has(role.toLowerCase());
}

// Mirror backend RBAC for UI visibility only. Backend always re-enforces.
// (Subset; backend `has_permission` is authoritative.)
const ROLE_PERMS: Record<string, Set<string>> = {
  owner: new Set(["*"]),
  administrator: new Set(["*"]),
  admin: new Set(["*"]), // legacy -> administrator (no owner-only)
  operations: new Set([
    "inventory.view",
    "inventory.adjust",
    "orders.view",
    "orders.update",
    "orders.cancel",
    "orders.fulfill",
    "customers.view",
    "content.view",
    "ops.view",
    "ops.execute",
    "audit.view",
    "analytics.view",
  ]),
  content_manager: new Set([
    "products.view",
    "products.create",
    "products.update",
    "products.publish",
    "inventory.view",
    "content.view",
    "content.update",
    "content.publish",
    "settings.view",
  ]),
  support: new Set(["orders.view", "customers.view", "content.view"]),
  customer: new Set(),
};

export function hasAdminPermission(
  role: string | null | undefined,
  permission: string,
): boolean {
  if (!role) return false;
  const key = role.toLowerCase();
  const perms =
    ROLE_PERMS[key] ??
    ROLE_PERMS[key === "admin" ? "administrator" : key] ??
    new Set<string>();
  if (perms.has("*")) {
    // legacy admin / administrator / owner; ownership-only checks enforced server-side
    if (permission === "roles.assign_owner" && key !== "owner") return false;
    return true;
  }
  return perms.has(permission);
}
