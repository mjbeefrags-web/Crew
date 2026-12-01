"""WS1-M2 RBAC + admin audit log tests."""

import pytest
from sqlalchemy import select

from app.core.audit import request_id_from
from app.core.rbac import (
    ADMINISTRATOR_PERMISSIONS,
    LEGACY_ADMIN,
    OWNER_PERMISSIONS,
    Permission,
    Role,
    can_assign_role,
    has_permission,
    is_admin_role,
    is_owner,
    normalize_role,
    permissions_for,
)
from app.models import AdminAuditLog
from tests.test_api import create_user

# ---------- pure RBAC unit tests ----------


def test_roles_exist() -> None:
    assert {r.value for r in Role} >= {
        "owner",
        "administrator",
        "operations",
        "content_manager",
        "support",
        "customer",
    }


def test_deny_by_default_and_unknown_role() -> None:
    assert permissions_for(None) == frozenset()
    assert permissions_for("") == frozenset()
    assert permissions_for("not-a-role") == frozenset()
    assert permissions_for("customer") == frozenset()
    assert not has_permission("customer", Permission.PRODUCTS_VIEW)
    assert not has_permission("not-a-role", Permission.AUDIT_VIEW)


def test_legacy_admin_maps_to_administrator() -> None:
    assert normalize_role("admin") == "administrator"
    assert is_admin_role("admin")
    assert permissions_for("admin") == ADMINISTRATOR_PERMISSIONS
    assert permissions_for(LEGACY_ADMIN) == ADMINISTRATOR_PERMISSIONS


def test_owner_has_all_administrator_subset() -> None:
    assert OWNER_PERMISSIONS >= ADMINISTRATOR_PERMISSIONS
    assert has_permission("owner", Permission.ROLES_ASSIGN_OWNER)
    assert not has_permission("administrator", Permission.ROLES_ASSIGN_OWNER)
    assert is_owner("owner")


@pytest.mark.parametrize(
    "role,perm,expected",
    [
        ("owner", Permission.PRODUCTS_DELETE, True),
        ("administrator", Permission.PRODUCTS_DELETE, True),
        ("operations", Permission.PRODUCTS_DELETE, False),
        ("operations", Permission.INVENTORY_ADJUST, True),
        ("operations", Permission.ORDERS_CANCEL, True),
        ("operations", Permission.PRODUCTS_UPDATE, False),
        ("content_manager", Permission.CONTENT_PUBLISH, True),
        ("content_manager", Permission.ORDERS_UPDATE, False),
        ("content_manager", Permission.INVENTORY_ADJUST, False),
        ("support", Permission.ORDERS_VIEW, True),
        ("support", Permission.ORDERS_UPDATE, False),
        ("support", Permission.CUSTOMERS_ACCOUNT_STATUS, False),
        ("support", Permission.ROLES_MANAGE, False),
        ("customer", Permission.ORDERS_VIEW, False),
    ],
)
def test_permission_matrix(role: str, perm: Permission, expected: bool) -> None:
    assert has_permission(role, perm) is expected


def test_no_privilege_escalation_in_role_assignment() -> None:
    # operations cannot grant a role whose perms exceed its own
    assert not can_assign_role("operations", "owner", "customer")
    assert not can_assign_role("operations", "administrator", "customer")
    assert not can_assign_role("support", "operations", "customer")
    # cannot grant owner-only role
    assert not can_assign_role("administrator", "owner", "customer")
    # owner can
    assert can_assign_role("owner", "owner", "customer")
    assert can_assign_role("owner", "administrator", "customer")
    # cannot assign a permission you do not possess / nonexistent role
    assert not can_assign_role("operations", "content_manager", "customer")
    assert not can_assign_role("owner", "nope", "customer")
    # requires users.manage + roles.manage
    assert not can_assign_role("support", "support", "customer")


def test_request_id_safety() -> None:
    assert request_id_from("abc-123_X").startswith("abc") or len(request_id_from("abc-123_X")) == 32
    assert len(request_id_from("x" * 999)) == 32  # too long -> generated
    assert len(request_id_from("bad value!")) == 32  # unsafe -> generated
    assert len(request_id_from(None)) == 32


# ---------- audit scrubbing ----------


def test_audit_scrubs_secrets() -> None:
    from app.core.audit import _scrub

    out = _scrub(
        {
            "password": "x",
            "access_token": "y",
            "api_key": "z",
            "email": "a@b.c",
            "nested": {"secret": "s", "ok": 1},
            "delta": 5,
        }
    )
    assert out["password"] == "[redacted]"
    assert out["access_token"] == "[redacted]"
    assert out["api_key"] == "[redacted]"
    assert out["email"] == "[redacted]"
    assert out["nested"]["secret"] == "[redacted]"
    assert out["nested"]["ok"] == 1
    assert out["delta"] == 5


# ---------- API integration ----------


@pytest.mark.asyncio
async def test_customer_cannot_access_admin_or_grant_roles(client) -> None:
    _, customer = await create_user(client, email="c@example.com")
    h = {"Authorization": f"Bearer {customer}"}
    assert (await client.get("/api/v1/admin/customers", headers=h)).status_code == 403
    assert (await client.get("/api/v1/admin/audit", headers=h)).status_code == 403
    # customer cannot grant role; customer can't reach endpoint
    assert (
        await client.patch(
            "/api/v1/admin/customers/"
            + "00000000-0000-0000-0000-000000000000"
            + "/role?role=owner",
            headers=h,
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_role_specific_permissions_enforced_server_side(client) -> None:
    # support has no orders.update / inventory.adjust / products.create
    _, support = await create_user(client, role="support", email="s@example.com")
    h = {"Authorization": f"Bearer {support}"}
    assert (await client.get("/api/v1/admin/orders", headers=h)).status_code == 200
    assert (
        await client.patch(
            "/api/v1/admin/orders/00000000-0000-0000-0000-000000000000/status",
            json={"status": "shipped"},
            headers=h,
        )
    ).status_code == 403
    assert (await client.post("/api/v1/admin/products", json={}, headers=h)).status_code in (
        403,
        422,
    )
    assert (await client.get("/api/v1/admin/audit", headers=h)).status_code == 403
    # support can't disable customers
    assert (
        await client.patch(
            "/api/v1/admin/customers/00000000-0000-0000-0000-000000000000/status?active=false",
            headers=h,
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_existing_admin_workflows_still_work_for_administrator(client) -> None:
    _, admin = await create_user(client, role="admin", email="a@example.com")
    h = {"Authorization": f"Bearer {admin}"}
    assert (await client.get("/api/v1/admin/products", headers=h)).status_code == 200
    assert (await client.get("/api/v1/admin/customers", headers=h)).status_code == 200
    assert (await client.get("/api/v1/admin/orders", headers=h)).status_code == 200
    assert (await client.get("/api/v1/admin/metrics", headers=h)).status_code == 200
    # admin (legacy) maps to administrator
    assert (await client.get("/api/v1/admin/audit", headers=h)).status_code == 200


@pytest.mark.asyncio
async def test_role_assignment_and_owner_protection_and_audit(client) -> None:
    sessions = client._transport.app.state.test_sessions
    owner, owner_tok = await create_user(client, role="owner", email="owner@example.com")
    target, _ = await create_user(client, role="support", email="t@example.com")
    h = {"Authorization": f"Bearer {owner_tok}", "X-Request-ID": "req-123"}

    # owner assigns operations
    r = await client.patch(f"/api/v1/admin/customers/{target.id}/role?role=operations", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["role"] == "operations"

    # cannot grant owner without being owner... owner can; test last-owner protection instead
    # demote target etc; last-owner protection on the only owner:
    r = await client.patch(f"/api/v1/admin/customers/{owner.id}/role?role=support", headers=h)
    assert r.status_code == 409  # last_owner_protected

    # audit recorded, append-only, no secrets
    async with sessions() as session:
        rows = (await session.scalars(select(AdminAuditLog))).all()
    actions = {row.action for row in rows}
    assert "role.assign" in actions
    for row in rows:
        blob = str(row.context).lower()
        assert "password" not in blob and "token" not in blob
    # read-only endpoint returns audit
    a = await client.get("/api/v1/admin/audit", headers=h)
    assert a.status_code == 200
    assert any(x["action"] == "role.assign" for x in a.json()["items"])


@pytest.mark.asyncio
async def test_failed_authorization_is_audited(client) -> None:
    sessions = client._transport.app.state.test_sessions
    _, support = await create_user(client, role="support", email="s@example.com")
    h = {"Authorization": f"Bearer {support}"}
    await client.get("/api/v1/admin/audit", headers=h)  # 403
    async with sessions() as session:
        rows = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.action == "authorization.denied")
            )
        ).all()
    assert len(rows) >= 1
    assert rows[0].outcome == "denied"


@pytest.mark.asyncio
async def test_no_self_escalation_to_owner(client) -> None:
    _, admin = await create_user(client, role="administrator", email="a@example.com")
    # find self id
    me = (await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {admin}"})).json()
    h = {"Authorization": f"Bearer {admin}"}
    r = await client.patch(f"/api/v1/admin/customers/{me['id']}/role?role=owner", headers=h)
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_support_cannot_access_reviewed_admin_endpoints(client) -> None:
    _, support = await create_user(client, role="support", email="s@example.com")
    h = {"Authorization": f"Bearer {support}"}
    # Support must NOT have these unless explicitly granted.
    assert (
        await client.post(
            "/api/v1/admin/uploads", json={"filename": "x.png", "data": ""}, headers=h
        )
    ).status_code == 403
    assert (await client.get("/api/v1/admin/metrics", headers=h)).status_code == 403
    assert (await client.get("/api/v1/admin/analytics/events", headers=h)).status_code == 403
    assert (await client.get("/api/v1/admin/analytics/live", headers=h)).status_code == 403
    assert (await client.get("/api/v1/admin/ai/tools", headers=h)).status_code == 403
    assert (
        await client.post("/api/v1/admin/ai/advise", json={"question": "x"}, headers=h)
    ).status_code == 403
    assert (
        await client.post("/api/v1/admin/categories", json={"name": "xy", "slug": "xy"}, headers=h)
    ).status_code == 403
    assert (
        await client.post("/api/v1/admin/collections", json={"name": "xy", "slug": "xy"}, headers=h)
    ).status_code == 403
    assert (await client.get("/api/admin/system/status", headers=h)).status_code == 403


@pytest.mark.asyncio
async def test_content_manager_boundaries(client) -> None:
    _, cm = await create_user(client, role="content_manager", email="cm@example.com")
    h = {"Authorization": f"Bearer {cm}"}
    assert (
        await client.post("/api/v1/admin/categories", json={"name": "xy", "slug": "xy"}, headers=h)
    ).status_code == 201
    # no order mutation, no inventory, no system ops, no metrics
    assert (
        await client.patch(
            "/api/v1/admin/orders/00000000-0000-0000-0000-000000000000/status",
            json={"status": "shipped"},
            headers=h,
        )
    ).status_code == 403
    assert (
        await client.post(
            "/api/v1/admin/inventory/00000000-0000-0000-0000-000000000000/adjust",
            json={"delta": 1, "reason": "restock"},
            headers=h,
        )
    ).status_code == 403
    assert (await client.get("/api/admin/system/status", headers=h)).status_code == 403
    assert (await client.get("/api/v1/admin/metrics", headers=h)).status_code == 403


@pytest.mark.asyncio
async def test_operations_boundaries(client) -> None:
    _, ops = await create_user(client, role="operations", email="ops@example.com")
    h = {"Authorization": f"Bearer {ops}"}
    assert (
        await client.post(
            "/api/v1/admin/inventory/00000000-0000-0000-0000-000000000000/adjust",
            json={"delta": 1, "reason": "restock"},
            headers=h,
        )
    ).status_code in (403, 404)
    # operations has analytics/ops; no product create/delete, no role management
    assert (await client.post("/api/v1/admin/products", json={}, headers=h)).status_code in (
        403,
        422,
    )
    assert (
        await client.patch(
            "/api/v1/admin/customers/00000000-0000-0000-0000-000000000000/role?role=owner",
            headers=h,
        )
    ).status_code == 403
    assert (await client.get("/api/v1/admin/metrics", headers=h)).status_code == 200
    assert (await client.get("/api/admin/system/status", headers=h)).status_code == 200


@pytest.mark.asyncio
async def test_concurrent_last_owner_invariant_serialized(client) -> None:
    """Invariant check. Real concurrent `asyncio.gather` on sqlite cannot model
    PostgreSQL `FOR UPDATE` serialization; the implementation row-locks active
    owners. Concurrent-on-PostgreSQL NOT verified in this environment.
    """
    sessions = client._transport.app.state.test_sessions
    o1, t1 = await create_user(client, role="owner", email="o1@example.com")
    o2, t2 = await create_user(client, role="owner", email="o2@example.com")
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}
    # serialized demotion of one owner is allowed (by the other owner)...
    assert (
        await client.patch(f"/api/v1/admin/customers/{o1.id}/role?role=support", headers=h2)
    ).status_code == 200
    # ...but then the final owner cannot be removed.
    assert (
        await client.patch(f"/api/v1/admin/customers/{o2.id}/role?role=support", headers=h1)
    ).status_code in (403, 409)
    async with sessions() as session:
        from sqlalchemy import select as _sel

        from app.models import User as _U

        owners = (
            await session.scalars(_sel(_U).where(_U.role == "owner", _U.is_active.is_(True)))
        ).all()
    assert len(owners) == 1
