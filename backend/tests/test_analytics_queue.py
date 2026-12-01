"""Batched analytics ingestion: queue bounds, batch writes and fallbacks."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app import models  # noqa: F401
from app.analytics.queue import DEAD_LETTER_KEY, QUEUE_KEY, AnalyticsBatcher
from app.db.base import Base
from app.models import AnalyticsEvent


class FakeRedis:
    """Only the list/hash commands the batcher uses."""

    def __init__(self) -> None:
        self.lists: dict[str, list[str]] = {}
        self.hashes: dict[str, dict[str, int]] = {}
        self.fail = False

    def _check(self) -> None:
        if self.fail:
            raise RuntimeError("redis unavailable")

    async def llen(self, key: str) -> int:
        self._check()
        return len(self.lists.get(key, []))

    async def lpush(self, key: str, *values: Any) -> int:
        self._check()
        bucket = self.lists.setdefault(key, [])
        for value in values:
            bucket.insert(0, value.decode() if isinstance(value, bytes) else str(value))
        return len(bucket)

    async def ltrim(self, key: str, start: int, stop: int) -> None:
        self._check()
        bucket = self.lists.get(key, [])
        end = len(bucket) if stop < 0 else stop + 1
        self.lists[key] = bucket[start:end]

    async def rpop(self, key: str, count: int | None = None) -> Any:
        self._check()
        bucket = self.lists.get(key, [])
        if count is None:
            return bucket.pop() if bucket else None
        taken = bucket[-count:]
        del bucket[len(bucket) - len(taken) :]
        return taken

    async def hincrby(self, key: str, field: str, amount: int = 1) -> int:
        self._check()
        bucket = self.hashes.setdefault(key, {})
        bucket[field] = bucket.get(field, 0) + amount
        return bucket[field]


@pytest.fixture
async def factory():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


def event(session_id: str = "session-1") -> dict[str, Any]:
    return {
        "session_id": session_id,
        "type": "product_view",
        "product_slug": "test-hoodie",
        "created_at": datetime.now(UTC).isoformat(),
    }


async def stored_rows(factory) -> int:
    async with factory() as session:
        return int(await session.scalar(select(func.count()).select_from(AnalyticsEvent)) or 0)


async def test_enqueue_returns_false_without_redis(factory):
    batcher = AnalyticsBatcher(None, factory)
    assert batcher.enabled is False
    assert await batcher.enqueue(event()) is False
    assert await batcher.flush() == 0


async def test_flush_writes_one_batch(factory):
    redis = FakeRedis()
    batcher = AnalyticsBatcher(redis, factory, batch_size=50)
    for index in range(3):
        assert await batcher.enqueue(event(f"session-{index}")) is True
    assert len(redis.lists[QUEUE_KEY]) == 3

    assert await batcher.flush() == 3
    assert await stored_rows(factory) == 3
    assert redis.lists[QUEUE_KEY] == []
    assert redis.hashes["analytics:events:stats"]["written"] == 3
    assert batcher.received == 3 and batcher.written == 3


async def test_queue_is_capped(factory):
    redis = FakeRedis()
    batcher = AnalyticsBatcher(redis, factory, queue_max=2)
    assert await batcher.enqueue(event("a")) is True
    assert await batcher.enqueue(event("b")) is True
    # Accepted (the visitor never sees an error) but never queued.
    assert await batcher.enqueue(event("c")) is True
    assert len(redis.lists[QUEUE_KEY]) == 2
    assert batcher.dropped == 1


class BrokenSession:
    async def __aenter__(self):
        raise RuntimeError("database unavailable")

    async def __aexit__(self, *exc):
        return False


def broken_factory() -> BrokenSession:
    return BrokenSession()


async def test_repeated_failures_are_dead_lettered(factory):
    redis = FakeRedis()
    batcher = AnalyticsBatcher(redis, broken_factory, batch_size=10)  # type: ignore[arg-type]
    await batcher.enqueue(event())
    await batcher.enqueue(event("b"))

    assert await batcher.flush() == 0
    assert len(redis.lists[QUEUE_KEY]) == 2  # requeued for another attempt
    assert await batcher.flush() == 0
    assert await batcher.flush() == 0
    assert len(redis.lists.get(DEAD_LETTER_KEY, [])) == 2
    assert redis.lists[QUEUE_KEY] == []
    assert batcher.dead_lettered == 2


async def test_enqueue_failure_falls_back_to_caller(factory):
    redis = FakeRedis()
    redis.fail = True
    batcher = AnalyticsBatcher(redis, factory)
    assert await batcher.enqueue(event()) is False


async def test_malformed_payload_is_dropped_not_fatal(factory):
    redis = FakeRedis()
    batcher = AnalyticsBatcher(redis, factory)
    await redis.lpush(QUEUE_KEY, "not-json", "[]")
    assert await batcher.flush() == 0
    assert batcher.dropped == 2


async def test_stats_report_depth(factory):
    redis = FakeRedis()
    batcher = AnalyticsBatcher(redis, factory, batch_size=10)
    await batcher.enqueue(event())
    stats = await batcher.stats()
    assert stats["enabled"] is True
    assert stats["mode"] == "redis_batch"
    assert stats["queue_depth"] == 1


async def test_events_endpoint_still_stores_inline_without_redis(client):
    response = await client.post(
        "/api/v1/analytics/events",
        json={"session_id": "fallback-session", "type": "page_view"},
    )
    assert response.status_code == 202
    assert response.json() == {"accepted": True}
