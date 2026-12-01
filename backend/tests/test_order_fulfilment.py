"""Order fulfilment + COD payment lifecycle.

Regression tests for the order state machine. Checkout writes
``status="confirmed"``; admin must be able to move that order through
fulfilment or cancel it, release stock, and reconcile cash-on-delivery.
"""

from __future__ import annotations

from uuid import UUID

import pytest
from sqlalchemy import select

from app.models import Payment, ProductVariant
from tests.test_api import create_product, create_user

SHIPPING = {
    "first_name": "Buyer",
    "last_name": "One",
    "email": "buyer@example.com",
    "address_line1": "12 Test Road",
    "city": "Cairo",
    "country_code": "EG",
}


async def _make_order(client, product_id, key: str) -> dict:
    added = await client.post(
        "/api/v1/cart/items",
        json={"product_id": str(product_id), "size": "M", "color": "Black", "quantity": 1},
    )
    assert added.status_code == 200
    checkout = await client.post(
        "/api/v1/checkout",
        headers={"Idempotency-Key": key},
        json={
            "lines": [
                {"product_id": str(product_id), "size": "M", "color": "Black", "quantity": 1}
            ],
            "shipping": SHIPPING,
        },
    )
    assert checkout.status_code == 201
    order = checkout.json()
    assert order["status"] == "confirmed"
    assert order["payment_status"] == "pending"
    return order


async def _admin_headers(client) -> dict[str, str]:
    _, token = await create_user(client, role="admin", email="ops@example.test")
    return {"Authorization": f"Bearer {token}"}


async def _stock(client, variant_id) -> int:
    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        return int(
            await session.scalar(
                select(ProductVariant.stock_quantity).where(ProductVariant.id == variant_id)
            )
            or 0
        )


@pytest.mark.asyncio
async def test_confirmed_order_can_move_through_fulfilment(client):
    product_id, _ = await create_product(client, stock=5)
    order = await _make_order(client, product_id, "fulfil-0001-key")
    admin = await _admin_headers(client)

    # status filter accepts the real status and does not 422
    listed = await client.get("/api/v1/admin/orders", params={"status": "confirmed"}, headers=admin)
    assert listed.status_code == 200
    assert any(row["id"] == order["id"] for row in listed.json()["items"])

    oid = order["id"]
    for target in ("processing", "shipped", "delivered"):
        resp = await client.patch(
            f"/api/v1/admin/orders/{oid}/status", json={"status": target}, headers=admin
        )
        assert resp.status_code == 200, resp.text
        assert resp.json()["status"] == target


@pytest.mark.asyncio
async def test_cancel_confirmed_order_releases_stock_and_is_no_charge(client):
    product_id, variant_id = await create_product(client, stock=5)
    order = await _make_order(client, product_id, "cancel-0001-key")
    admin = await _admin_headers(client)

    assert await _stock(client, variant_id) == 4  # reserved at checkout

    cancelled = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status", json={"status": "cancelled"}, headers=admin
    )
    assert cancelled.status_code == 200, cancelled.text
    body = cancelled.json()
    assert body["status"] == "cancelled"
    # Cash on delivery: nothing was charged, so nothing is refunded.
    assert body["payment_status"] == "no_charge"
    assert await _stock(client, variant_id) == 5  # stock restored

    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        payment = await session.scalar(select(Payment).where(Payment.order_id == UUID(order["id"])))
        assert payment is not None and payment.status == "no_charge" and payment.provider == "cash"


@pytest.mark.asyncio
async def test_cannot_skip_fulfilment_from_confirmed(client):
    product_id, _ = await create_product(client, stock=5)
    order = await _make_order(client, product_id, "skip-0001-key")
    admin = await _admin_headers(client)
    resp = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status", json={"status": "delivered"}, headers=admin
    )
    assert resp.status_code == 409
    assert resp.json()["detail"]["code"] == "invalid_order_transition"


@pytest.mark.asyncio
async def test_mark_cash_on_delivery_collected_is_idempotent(client):
    product_id, _ = await create_product(client, stock=5)
    order = await _make_order(client, product_id, "cod-0001-key")
    admin = await _admin_headers(client)

    url = f"/api/v1/admin/orders/{order['id']}/payment/collected"
    first = await client.patch(url, headers=admin)
    assert first.status_code == 200, first.text
    assert first.json()["payment_status"] == "collected"

    second = await client.patch(url, headers=admin)
    assert second.status_code == 200
    assert second.json()["payment_status"] == "collected"


@pytest.mark.asyncio
async def test_mark_collected_requires_permission(client):
    product_id, _ = await create_product(client, stock=5)
    order = await _make_order(client, product_id, "cod-0002-key")
    _, customer = await create_user(client, role="customer", email="cust@example.test")
    resp = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/payment/collected",
        headers={"Authorization": f"Bearer {customer}"},
    )
    assert resp.status_code == 403
