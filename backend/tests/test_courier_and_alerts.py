"""Bosta courier updates, Discord notes and admins' own AI models."""

from __future__ import annotations

from pydantic import SecretStr
from sqlalchemy import update

from app.core.config import Settings, get_settings
from app.integrations import bosta, discord
from app.models import Order
from tests.test_api import create_product
from tests.test_order_fulfilment import _admin_headers, _make_order


def test_courier_states_only_move_orders_forward():
    assert bosta.next_status("processing", "41") == "shipped"
    assert bosta.next_status("confirmed", "Out for delivery") == "shipped"
    assert bosta.next_status("shipped", "45") == "delivered"
    # Never backwards, never skipping, never from a cancelled order.
    assert bosta.next_status("delivered", "41") is None
    assert bosta.next_status("processing", "45") is None
    assert bosta.next_status("cancelled", "41") is None
    assert bosta.next_status("processing", "46") is None


def test_bosta_is_off_without_a_key():
    assert not bosta.enabled(Settings(_env_file=None, bosta_api_key=None))
    assert bosta.enabled(Settings(_env_file=None, bosta_api_key=SecretStr("k")))


async def test_discord_without_a_url_is_silent():
    await discord.send(Settings(_env_file=None, discord_webhook_url=None), "t", ["x"])


def _with(client, **values):
    app = client._transport.app
    current = app.dependency_overrides[get_settings]()
    changed = current.model_copy(update=values)
    app.dependency_overrides[get_settings] = lambda: changed
    return changed


async def _tracked_order(client, key: str, status: str) -> str:
    product_id, _ = await create_product(client)
    order = await _make_order(client, product_id, key)
    factory = client._transport.app.state.test_sessions
    async with factory() as session:
        await session.execute(
            update(Order)
            .where(Order.id == __import__("uuid").UUID(order["id"]))
            .values(courier_tracking="TRK000001", status=status)
        )
        await session.commit()
    return order["id"]


async def test_webhook_rejects_unknown_senders(client):
    _with(client, bosta_webhook_secret=SecretStr("s3cret"))
    for headers in ({}, {"Authorization": "wrong"}):
        response = await client.post(
            "/api/v1/webhooks/bosta", json={"trackingNumber": "X", "state": 41}, headers=headers
        )
        assert response.status_code == 401
    _with(client, bosta_webhook_secret=None)
    response = await client.post(
        "/api/v1/webhooks/bosta",
        json={"trackingNumber": "X", "state": 41},
        headers={"Authorization": ""},
    )
    assert response.status_code == 401


async def test_webhook_moves_a_tracked_order_forward(client):
    _with(client, bosta_webhook_secret=SecretStr("s3cret"))
    order_id = await _tracked_order(client, "courier-forward-0001", "processing")
    auth = {"Authorization": "s3cret"}
    sent = await client.post(
        "/api/v1/webhooks/bosta", json={"trackingNumber": "TRK000001", "state": 41}, headers=auth
    )
    assert sent.status_code == 204
    admin = await _admin_headers(client)
    order = (await client.get(f"/api/v1/admin/orders/{order_id}", headers=admin)).json()
    assert order["status"] == "shipped"
    assert order["courier_tracking"] == "TRK000001"
    assert order["courier_state"] == "41"
    # A return does not move it; it is only recorded.
    await client.post(
        "/api/v1/webhooks/bosta", json={"trackingNumber": "TRK000001", "state": 46}, headers=auth
    )
    order = (await client.get(f"/api/v1/admin/orders/{order_id}", headers=admin)).json()
    assert order["status"] == "shipped" and order["courier_state"] == "46"


async def test_admin_ai_model_must_be_https(client):
    admin = await _admin_headers(client)
    response = await client.post(
        "/api/v1/admin/ai/advise",
        json={"question": "x", "api_url": "http://evil.example/v1", "api_key": "k"},
        headers=admin,
    )
    assert response.status_code == 422
