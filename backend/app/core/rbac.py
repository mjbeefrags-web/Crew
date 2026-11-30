"""Role-based access control (WS1-M2).

Single source of truth for admin roles + granular permissions.
**Deny by default.** Enforcement is server-side (never trust React).
Keeps backward compatibility with the existing ``role="admin"`` value,
which is treated as :data:`Role.ADMINISTRATOR`.
"""

from __future__ import annotations

from enum import StrEnum


class Role(StrEnum):
    OWNER = "owner"
    ADMINISTRATOR = "administrator"
    OPERATIONS = "operations"
    CONTENT_MANAGER = "content_manager"
    SUPPORT = "support"
    CUSTOMER = "customer"


# Backward-compatible legacy value used by existing rows + tests + create_admin.
LEGACY_ADMIN = "admin"

# Roles that may access any admin surface (not "customer").
ADMIN_ROLES: frozenset[str] = frozenset(
    {
        Role.OWNER,
        Role.ADMINISTRATOR,
        Role.OPERATIONS,
        Role.CONTENT_MANAGER,
        Role.SUPPORT,
        LEGACY_ADMIN,
    }
)


class Permission(StrEnum):
    # products
    PRODUCTS_VIEW = "products.view"
    PRODUCTS_CREATE = "products.create"
    PRODUCTS_UPDATE = "products.update"
    PRODUCTS_DELETE = "products.delete"
    PRODUCTS_PUBLISH = "products.publish"
    # inventory
    INVENTORY_VIEW = "inventory.view"
    INVENTORY_ADJUST = "inventory.adjust"
    # orders
    ORDERS_VIEW = "orders.view"
    ORDERS_UPDATE = "orders.update"
    ORDERS_CANCEL = "orders.cancel"
    ORDERS_REFUND = "orders.refund"
    ORDERS_FULFILL = "orders.fulfill"
    # customers
    CUSTOMERS_VIEW = "customers.view"
    CUSTOMERS_UPDATE = "customers.update"
    CUSTOMERS_DELETE = "customers.delete"
    CUSTOMERS_ACCOUNT_STATUS = "customers.account_status"
    # content
    CONTENT_VIEW = "content.view"
    CONTENT_UPDATE = "content.update"
    CONTENT_PUBLISH = "content.publish"
    # store settings
    SETTINGS_VIEW = "settings.view"
    SETTINGS_UPDATE = "settings.update"
    # user / role management
    USERS_MANAGE = "users.manage"
    ROLES_MANAGE = "roles.manage"
    ROLES_ASSIGN_OWNER = "roles.assign_owner"
    # administrative operations
    OPS_VIEW = "ops.view"
    OPS_EXECUTE = "ops.execute"
    SYSTEM_ADMIN = "system.admin"
    SECURITY_ADMIN = "security.admin"
    # audit
    AUDIT_VIEW = "audit.view"
    # analytics / reporting
    ANALYTICS_VIEW = "analytics.view"


# Convenience sets.
_ALL: frozenset[Permission] = frozenset(Permission)

OWNER_PERMISSIONS: frozenset[Permission] = _ALL

ADMINISTRATOR_PERMISSIONS: frozenset[Permission] = _ALL - {
    Permission.ROLES_ASSIGN_OWNER,
}

OPERATIONS_PERMISSIONS: frozenset[Permission] = {
    Permission.INVENTORY_VIEW,
    Permission.INVENTORY_ADJUST,
    Permission.ORDERS_VIEW,
    Permission.ORDERS_UPDATE,
    Permission.ORDERS_CANCEL,
    Permission.ORDERS_FULFILL,
    Permission.CUSTOMERS_VIEW,
    Permission.CONTENT_VIEW,
    Permission.OPS_VIEW,
    Permission.OPS_EXECUTE,
    Permission.AUDIT_VIEW,
    Permission.ANALYTICS_VIEW,
}

CONTENT_MANAGER_PERMISSIONS: frozenset[Permission] = {
    Permission.PRODUCTS_VIEW,
    Permission.PRODUCTS_CREATE,
    Permission.PRODUCTS_UPDATE,
    Permission.PRODUCTS_PUBLISH,
    Permission.INVENTORY_VIEW,
    Permission.CONTENT_VIEW,
    Permission.CONTENT_UPDATE,
    Permission.CONTENT_PUBLISH,
    Permission.SETTINGS_VIEW,
}

SUPPORT_PERMISSIONS: frozenset[Permission] = {
    Permission.ORDERS_VIEW,
    Permission.CUSTOMERS_VIEW,
    Permission.CONTENT_VIEW,
}

CUSTOMER_PERMISSIONS: frozenset[Permission] = frozenset()

ROLE_PERMISSIONS: dict[str, frozenset[Permission]] = {
    Role.OWNER: OWNER_PERMISSIONS,
    Role.ADMINISTRATOR: ADMINISTRATOR_PERMISSIONS,
    Role.OPERATIONS: OPERATIONS_PERMISSIONS,
    Role.CONTENT_MANAGER: CONTENT_MANAGER_PERMISSIONS,
    Role.SUPPORT: SUPPORT_PERMISSIONS,
    Role.CUSTOMER: CUSTOMER_PERMISSIONS,
    # legacy alias
    LEGACY_ADMIN: ADMINISTRATOR_PERMISSIONS,
}

# Roles only an Owner may grant.
OWNER_ONLY_ROLES: frozenset[str] = frozenset({Role.OWNER})

ASSIGNABLE_ADMIN_ROLES: frozenset[str] = frozenset(
    {
        Role.ADMINISTRATOR,
        Role.OPERATIONS,
        Role.CONTENT_MANAGER,
        Role.SUPPORT,
    }
)

# Role names that count as "administrator-grade" for legacy `admin` checks.
LEGACY_ADMIN_EQUIVALENTS: frozenset[str] = frozenset({LEGACY_ADMIN, Role.ADMINISTRATOR})


def normalize_role(role: str | None) -> str:
    """Map legacy + unknown values safely. Unknown -> customer (deny)."""
    if not role:
        return Role.CUSTOMER
    value = role.strip().lower()
    if value == LEGACY_ADMIN:
        return Role.ADMINISTRATOR
    try:
        return Role(value).value
    except ValueError:
        return Role.CUSTOMER


def is_admin_role(role: str | None) -> bool:
    if not role:
        return False
    if role == LEGACY_ADMIN:
        return True
    return normalize_role(role) in {r.value for r in ADMIN_ROLES if isinstance(r, Role)}


def is_owner(role: str | None) -> bool:
    return normalize_role(role) == Role.OWNER


def permissions_for(role: str | None) -> frozenset[Permission]:
    """Deny-by-default: unknown role -> no permissions."""
    if not role:
        return frozenset()
    raw = role.strip().lower()
    if raw == LEGACY_ADMIN:
        return ADMINISTRATOR_PERMISSIONS
    try:
        key = Role(raw).value
    except ValueError:
        return frozenset()
    return ROLE_PERMISSIONS.get(key, frozenset())


def has_permission(role: str | None, permission: Permission) -> bool:
    return permission in permissions_for(role)


def can_assign_role(actor_role: str | None, target_role: str, current_role: str | None) -> bool:
    """Server-side role-assignment rule.

    - Deny by default.
    - Requires USERS_MANAGE (+ ROLES_MANAGE handled by caller dependency).
    - Cannot grant a role whose permissions exceed your own (no escalation).
    - Cannot grant permissions you do not possess.
    - Owner-only roles require Owner + ROLES_ASSIGN_OWNER.
    - Owner protection handled by caller (last-owner checks).
    """
    if not has_permission(actor_role, Permission.USERS_MANAGE):
        return False
    if not has_permission(actor_role, Permission.ROLES_MANAGE):
        return False
    target = target_role.strip().lower()
    if target == LEGACY_ADMIN:
        target = Role.ADMINISTRATOR.value
    # normalize + validate
    if target not in {r.value for r in Role}:
        return False
    # Modifying an existing Owner requires Owner.
    if normalize_role(current_role) == Role.OWNER.value and not is_owner(actor_role):
        return False
    if target == Role.CUSTOMER.value:
        # demoting to customer is allowed for manage_users holders
        return has_permission(actor_role, Permission.USERS_MANAGE)
    if target in OWNER_ONLY_ROLES:
        return is_owner(actor_role) and has_permission(actor_role, Permission.ROLES_ASSIGN_OWNER)
    # cannot grant a role whose permission set exceeds actor's own
    actor_perms = permissions_for(actor_role)
    target_perms = permissions_for(target)
    if not target_perms.issubset(actor_perms):
        return False
    return True
