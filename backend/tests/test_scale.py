"""What has to hold when many people use the shop at once."""

from __future__ import annotations

import asyncio
import time
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from app.analytics.metrics import compute_metrics
from app.analytics.queue import QUEUE_KEY, AnalyticsBatcher
from app.api.catalog import warm_catalog
from app.core import cache as cache_module
from app.core import security
from app.core.cache import GENERATION_KEY, ResponseCache
from app.models import AnalyticsEvent, Order, OrderItem, Payment
from tests.test_analytics_queue import FakeRedis, event, factory, stored_rows  # noqa: F401
from tests.test_api import create_product, create_user
from tests.test_cache import StubRedis
from tests.test_order_fulfilment import _admin_headers, _make_order


async def test_the_shop_keeps_answering_while_passwords_are_checked(monkeypatch):
    monkeypatch.setattr(security, "verify_password", lambda *_: time.sleep(0.2) or True)
    checks = asyncio.gather(*(security.verify_password_async("a", "b") for _ in range(3)))
    longest = 0.0
    while not checks.done():
        started = time.perf_counter()
        await asyncio.sleep(0.005)
        longest = max(longest, time.perf_counter() - started)
    assert await checks == [True, True, True]
    assert longest < 0.15


async def test_a_crowd_signing_in_is_told_instead_of_left_waiting(monkeypatch):
    monkeypatch.setattr(security, "MAX_WAITING_PASSWORDS", 2)
    monkeypatch.setattr(security, "verify_password", lambda *_: time.sleep(0.05) or True)
    answers = await asyncio.gather(
        *(security.verify_password_async("a", "b") for _ in range(3)), return_exceptions=True
    )
    refused = [answer for answer in answers if isinstance(answer, HTTPException)]
    assert len(refused) == 1 and refused[0].status_code == 503
    # The queue is empty again: the next person gets in.
    assert await security.verify_password_async("a", "b") is True


async def test_several_events_in_one_request_are_all_stored(client):
    response = await client.post(
        "/api/v1/analytics/events/batch",
        json={
            "session_id": "batch-session",
            "events": [
                {"type": "page_view", "destination": "/shop"},
                {"type": "product_view", "product_slug": "mind-01"},
            ],
        },
    )
    assert response.status_code == 202
    async with client._transport.app.state.test_sessions() as session:
        rows = (await session.scalars(select(AnalyticsEvent))).all()
    assert {(row.session_id, row.type) for row in rows} == {
        ("batch-session", "page_view"),
        ("batch-session", "product_view"),
    }


@pytest.mark.parametrize(
    "events, status",
    [([], 422), ([{"type": "page_view"}] * 51, 422), ([{"type": "made_up"}], 400)],
)
async def test_a_bad_batch_is_refused(client, events, status):
    body = {"session_id": "batch-session", "events": events}
    assert (await client.post("/api/v1/analytics/events/batch", json=body)).status_code == status


async def test_events_wait_for_company_or_for_time(factory, monkeypatch):  # noqa: F811
    clock = [1000.0]
    monkeypatch.setattr("app.analytics.queue.time.monotonic", lambda: clock[0])
    batcher = AnalyticsBatcher(FakeRedis(), factory, write_at=3, max_wait=900)
    assert await batcher.due() is False
    await batcher.enqueue(event("a"))
    assert await batcher.due() is False
    clock[0] += 899
    assert await batcher.due() is False
    clock[0] += 1
    assert await batcher.due() is True
    await batcher.write_all()
    assert await batcher.due() is False
    await batcher.enqueue_many([event(name) for name in "bcd"])
    assert await batcher.due() is True


async def test_write_all_empties_the_queue_in_batches(factory):  # noqa: F811
    batcher = AnalyticsBatcher(FakeRedis(), factory, batch_size=2)
    await batcher.enqueue_many([event(str(index)) for index in range(5)])
    await batcher.write_all()
    assert await stored_rows(factory) == 5


async def test_a_full_queue_keeps_the_oldest(factory):  # noqa: F811
    redis = FakeRedis()
    batcher = AnalyticsBatcher(redis, factory, queue_max=3)
    await batcher.enqueue_many([event("a"), event("b")])
    await batcher.enqueue_many([event("c"), event("d")])
    assert len(redis.lists[QUEUE_KEY]) == 3
    assert '"a"' in redis.lists[QUEUE_KEY][-1]
    assert (batcher.received, batcher.dropped) == (3, 1)


async def test_the_owner_sees_events_that_are_still_waiting(client):
    app = client._transport.app
    app.state.analytics = AnalyticsBatcher(FakeRedis(), app.state.test_sessions)
    await client.post(
        "/api/v1/analytics/events", json={"session_id": "waiting", "type": "page_view"}
    )
    async with app.state.test_sessions() as session:
        assert await session.scalar(select(func.count()).select_from(AnalyticsEvent)) == 0
    _, token = await create_user(client, role="owner", email="waiting-owner@example.test")
    live = await client.get(
        "/api/v1/admin/analytics/live", headers={"Authorization": f"Bearer {token}"}
    )
    assert live.json()["activeUsers"] == 1


async def test_a_sale_and_a_cancellation_show_in_the_shop_at_once(client):
    product_id, _ = await create_product(client, stock=3)

    async def shown() -> int:
        body = (await client.get("/api/v1/products/test-hoodie")).json()
        return body["variants"][0]["stockQuantity"]

    assert await shown() == 3
    order = await _make_order(client, product_id, "scale-order-0001")
    assert await shown() == 2
    cancelled = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        headers=await _admin_headers(client),
        json={"status": "cancelled"},
    )
    assert cancelled.status_code == 200
    assert await shown() == 3


async def test_a_missed_invalidation_is_made_good(monkeypatch):
    redis = StubRedis()
    cache = ResponseCache(redis)
    working, redis.incr = redis.incr, None  # Redis is away
    await cache.clear_prefix()
    redis.incr = working
    assert await cache.generation() == "1"
    assert [call for call in redis.calls if call == ("incr", GENERATION_KEY)] == [
        ("incr", GENERATION_KEY)
    ]


async def test_odd_searches_do_not_stay_for_hours(client):
    redis = StubRedis()
    client._transport.app.state.catalog_cache = ResponseCache(redis)

    async def lock(key, value, nx=False, ex=None):
        redis.calls.append(("set", key, ex))
        redis.data[key] = value
        return True

    redis.set = lock
    await client.get("/api/v1/products?sort=featured&page=1&page_size=48")
    await client.get("/api/v1/products?term=anything")
    kept = {
        call[1].split("?")[-1].split(":")[-1]: call[2]
        for call in redis.calls
        if call[0] == "set" and not call[1].endswith(":lock")
    }
    assert kept == {
        "sort=featured&page=1&page_size=48": cache_module.DEFAULT_TTL,
        "term=anything": cache_module.RARE_TTL,
    }


async def test_the_dashboard_sums(client):
    """Paid orders only, in the right period, per customer and per size."""
    _, variant_id = await create_product(client)
    now = datetime.now(UTC)

    def order(days_ago, email, payment="collected", status="delivered", quantity=1, size="M"):
        total = 1000 * quantity
        return Order(
            idempotency_key=uuid4().hex,
            email=email,
            first_name="A",
            last_name="B",
            shipping_address={},
            currency="EGP",
            subtotal_minor=total,
            delivery_minor=0,
            total_minor=total,
            status=status,
            created_at=now - timedelta(days=days_ago),
            items=[
                OrderItem(
                    variant_id=variant_id,
                    product_name="Hoodie",
                    sku=f"sku-{size}",
                    size=size,
                    color="Black",
                    unit_price_minor=1000,
                    quantity=quantity,
                )
            ],
            payments=[
                Payment(
                    provider="cash",
                    provider_reference=uuid4().hex,
                    status=payment,
                    amount_minor=total,
                    currency="EGP",
                )
            ],
        )

    async with client._transport.app.state.test_sessions() as session:
        session.add_all(
            [
                order(1, "one@example.test", quantity=2),
                order(5, "One@example.test", size="L"),
                order(2, "two@example.test"),
                order(2, "unpaid@example.test", payment="pending"),
                order(2, "gone@example.test", status="cancelled"),
                order(9, "before@example.test"),
                order(30, "long-ago@example.test"),
            ]
        )
        await session.commit()
        report = await compute_metrics(session, days=7)
    kpis = report["kpis"]
    assert (kpis["net_revenue_minor"], kpis["previous_revenue_minor"]) == (4000, 1000)
    assert (kpis["paid_orders"], kpis["units_sold"]) == (3, 4)
    assert (kpis["unique_customers"], kpis["repeat_customers"]) == (2, 1)
    assert kpis["estimated_lifespan_days"] == 4
    assert {row["key"]: row["units"] for row in report["breakdowns"]["sizes"]} == {"M": 3, "L": 1}
    assert sum(point["revenue_minor"] for point in report["trend"]) == 4000
    assert sum(point["units"] for point in report["trend"]) == 4
    assert sum(month["revenue_minor"] for month in report["months"]) == 5000
    # Customers' details have no business in a page of sums.
    assert "example.test" not in str(report)


async def test_the_shop_is_warm_before_its_first_visitor(client):
    app = client._transport.app
    await create_product(client)
    await app.state.catalog_cache.clear_prefix()
    async with app.state.test_sessions() as session:
        await warm_catalog(app, session)
    before = app.state.catalog_cache.misses
    assert (await client.get("/api/v1/products?page=1&page_size=24")).status_code == 200
    assert app.state.catalog_cache.misses == before
