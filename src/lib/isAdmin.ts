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
