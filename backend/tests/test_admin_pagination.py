"""WS1-M3: admin pagination envelopes, order filters and order detail."""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from app.models import Order, OrderItem, ProductVariant
from tests.test_api import create_product, create_user


async def seed_orders(client, count: int = 3) -> list[str]:
    """Create deterministic orders with distinct states and dates."""
    _, variant_id = await create_product(client)
    sessions = client._transport.app.state.test_sessions
    statuses = ["processing", "shipped", "delivered"]
    created: list[str] = []
    async with sessions() as session:
        variant = await session.get(ProductVariant, variant_id)
        assert variant is not None
        for index in range(count):
            order = Order(
                idempotency_key=f"m3-order-{index}-{uuid4()}",
                email=f"buyer{index}@example.com",
                first_name="Buyer",
                last_name=str(index),
                shipping_address={"city": "Cairo", "country_code": "EG"},
                currency="USD",
                subtotal_minor=1000 + index,
                delivery_minor=0,
                total_minor=1000 + index,
                status=statuses[index % len(statuses)],
                created_at=datetime.now(UTC) - timedelta(days=index),
            )
            order.items.append(
                OrderItem(
                    variant_id=variant.id,
                    product_name="Test Hoodie",
                    sku=variant.sku,
                    size=variant.size,
                    color=variant.color,
                    unit_price_minor=1000,
                    quantity=1,
                )
            )
            session.add(order)
            await session.flush()
            created.append(str(order.id))
        await session.commit()
    return created


async def owner_headers(client) -> dict[str, str]:
    _, token = await create_user(client, role="owner", email="owner@example.com")
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_admin_products_use_pagination_envelope(client) -> None:
    headers = await owner_headers(client)
    await create_product(client)

    first = await client.get("/api/v1/admin/products?page_size=1", headers=headers)
    assert first.status_code == 200
    body = first.json()
    assert set(body) >= {"items", "total", "page", "page_size"}
    assert body["total"] == 1
    assert body["page"] == 1
    assert body["page_size"] == 1
    assert len(body["items"]) == 1

    empty = await client.get("/api/v1/admin/products?page=2&page_size=1", headers=headers)
    assert empty.status_code == 200
    assert empty.json()["items"] == []
    assert empty.json()["total"] == 1


@pytest.mark.asyncio
async def test_admin_customers_and_audit_use_pagination_envelope(client) -> None:
    headers = await owner_headers(client)
    await create_user(client, email="second@example.com")

    customers = await client.get("/api/v1/admin/customers?page_size=1", headers=headers)
    assert customers.status_code == 200
    assert customers.json()["total"] >= 2
    assert len(customers.json()["items"]) == 1

    audit = await client.get("/api/v1/admin/audit", headers=headers)
    assert audit.status_code == 200
    assert set(audit.json()) >= {"items", "total", "page", "page_size"}


@pytest.mark.asyncio
async def test_admin_orders_paginate_and_report_total(client) -> None:
    headers = await owner_headers(client)
    await seed_orders(client, count=3)

    page_one = await client.get("/api/v1/admin/orders?page=1&page_size=2", headers=headers)
    assert page_one.status_code == 200
    body = page_one.json()
    assert body["total"] == 3
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert len(body["items"]) == 2

    page_two = await client.get("/api/v1/admin/orders?page=2&page_size=2", headers=headers)
    assert page_two.status_code == 200
    assert page_two.json()["total"] == 3
    assert len(page_two.json()["items"]) == 1


@pytest.mark.asyncio
async def test_admin_order_filters_status_email_and_dates(client) -> None:
    headers = await owner_headers(client)
    await seed_orders(client, count=3)

    shipped = await client.get("/api/v1/admin/orders?status=shipped", headers=headers)
    assert shipped.status_code == 200
    assert shipped.json()["total"] == 1
    assert shipped.json()["items"][0]["status"] == "shipped"

    repeated = await client.get(
        "/api/v1/admin/orders?status=shipped&status=delivered", headers=headers
    )
    assert repeated.status_code == 200
    assert repeated.json()["total"] == 2

    by_email = await client.get("/api/v1/admin/orders?email=BUYER1", headers=headers)
    assert by_email.status_code == 200
    assert by_email.json()["total"] == 1
    assert by_email.json()["items"][0]["email"] == "buyer1@example.com"

    # created_at and order filters are stored/compared in UTC; use the UTC
    # date, not local date.today(), so the test is timezone-boundary safe.
    today = datetime.now(UTC).date().isoformat()
    yesterday = (datetime.now(UTC).date() - timedelta(days=1)).isoformat()
    today_only = await client.get(f"/api/v1/admin/orders?from_date={today}", headers=headers)
    assert today_only.status_code == 200
    assert today_only.json()["total"] == 1

    until_yesterday = await client.get(f"/api/v1/admin/orders?to_date={yesterday}", headers=headers)
    assert until_yesterday.status_code == 200
    assert until_yesterday.json()["total"] == 2

    invalid_status = await client.get("/api/v1/admin/orders?status=not-a-state", headers=headers)
    assert invalid_status.status_code == 422
    assert invalid_status.json()["detail"]["code"] == "invalid_order_status"

    invalid_range = await client.get(
        f"/api/v1/admin/orders?from_date={today}&to_date={yesterday}", headers=headers
    )
    assert invalid_range.status_code == 422
    assert invalid_range.json()["detail"]["code"] == "invalid_date_range"


@pytest.mark.asyncio
async def test_admin_order_detail_and_permissions(client) -> None:
    headers = await owner_headers(client)
    order_ids = await seed_orders(client, count=1)

    detail = await client.get(f"/api/v1/admin/orders/{order_ids[0]}", headers=headers)
    assert detail.status_code == 200
    body = detail.json()
    assert body["email"] == "buyer0@example.com"
    assert body["items"][0]["sku"]

    missing = await client.get(f"/api/v1/admin/orders/{uuid4()}", headers=headers)
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "order_not_found"

    _, support = await create_user(client, role="support", email="support@example.com")
    readable = await client.get(
        f"/api/v1/admin/orders/{order_ids[0]}",
        headers={"Authorization": f"Bearer {support}"},
    )
    assert readable.status_code == 200

    _, content = await create_user(client, role="content_manager", email="content@example.com")
    forbidden = await client.get(
        f"/api/v1/admin/orders/{order_ids[0]}",
        headers={"Authorization": f"Bearer {content}"},
    )
    assert forbidden.status_code == 403


@pytest.mark.asyncio
async def test_audit_total_grows_with_audited_actions(client) -> None:
    headers = await owner_headers(client)
    order_ids = await seed_orders(client, count=1)

    before = await client.get("/api/v1/admin/audit", headers=headers)
    assert before.json()["total"] == 0

    moved = await client.patch(
        f"/api/v1/admin/orders/{order_ids[0]}/status",
        json={"status": "shipped"},
        headers=headers,
    )
    assert moved.status_code == 200

    after = await client.get("/api/v1/admin/audit?page_size=10", headers=headers)
    body = after.json()
    assert body["total"] == 1
    assert body["items"][0]["action"] == "order.status"
    assert body["items"][0]["resource_id"] == order_ids[0]
