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


async def test_a_repeated_courier_update_changes_nothing(client):
    _with(client, bosta_webhook_secret=SecretStr("s3cret"))
    order_id = await _tracked_order(client, "courier-repeat-0001", "processing")
    auth = {"Authorization": "s3cret"}
    body = {"trackingNumber": "TRK000001", "state": 41}
    for _ in range(2):
        response = await client.post("/api/v1/webhooks/bosta", json=body, headers=auth)
        assert response.status_code == 204
    admin = await _admin_headers(client)
    order = (await client.get(f"/api/v1/admin/orders/{order_id}", headers=admin)).json()
    assert order["status"] == "shipped"


def test_the_watcher_speaks_only_when_something_is_unusual():
    from app.daily_report import watch

    def week(values):
        return {"trend": [{"revenue_minor": v} for v in values]}

    calm = {"kpis": {"days_of_cover": 60}, "low_stock": [{"sku": "A", "stock": 3}]}
    assert watch(week([100] * 7), calm) == []
    assert "of the 7-day average" in watch(week([100] * 5 + [10, 0]), calm)[0]
    assert "double" in watch(week([100] * 5 + [300, 0]), calm)[0]
    busy = {"kpis": {"days_of_cover": 9}, "low_stock": [{"sku": "B", "stock": 0}]}
    notes = watch(week([100] * 7), busy)
    assert any("sold out: B" in note for note in notes)
    assert any("about 9 days" in note for note in notes)


def test_each_bot_has_its_channel_and_falls_back_to_one():
    both = Settings(
        _env_file=None,
        discord_business_webhook_url=SecretStr("https://b"),
        discord_devops_webhook_url=SecretStr("https://d"),
    )
    assert discord._url(both, "business") == "https://b"
    assert discord._url(both, "devops") == "https://d"
    one = Settings(_env_file=None, discord_webhook_url=SecretStr("https://one"))
    assert discord._url(one, "business") == discord._url(one, "devops") == "https://one"
    assert discord._url(Settings(_env_file=None), "devops") == ""


async def test_a_repeating_alert_is_sent_once_per_quiet_period(monkeypatch):
    sent: list[str] = []

    async def fake_send(settings, title, lines, colour=0, channel="business"):
        sent.append(title)

    monkeypatch.setattr(discord, "send", fake_send)
    discord._last_sent.clear()
    settings = Settings(_env_file=None)
    for _ in range(3):
        discord.notify(settings, "API: HTTP 500", ["x"], channel="devops", once_per="500:/x")
    discord.notify(settings, "other", ["y"], channel="devops", once_per="other")
    import asyncio

    await asyncio.sleep(0)
    assert sent == ["API: HTTP 500", "other"]


async def test_server_errors_reach_the_devops_channel(client, monkeypatch):
    calls: list[tuple[str, str]] = []
    monkeypatch.setattr(
        discord,
        "notify",
        lambda settings, title, lines, colour=0, channel="business", once_per=None: calls.append(
            (title, channel)
        ),
    )
    app = client._transport.app

    @app.get("/api/boom-test")
    async def boom():
        from fastapi.responses import JSONResponse

        return JSONResponse({"x": 1}, status_code=503)

    response = await client.get("/api/boom-test")
    assert response.status_code == 503
    assert ("API: HTTP 503", "devops") in calls
