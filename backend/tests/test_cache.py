import pytest

from app.core.cache import (
    CACHE_PREFIX,
    GENERATION_KEY,
    INVALIDATION_CHANNEL,
    MAX_MEMORY_ENTRIES,
    ResponseCache,
)


class StubRedis:
    """Minimal async Redis stand-in: get/set/incr/publish plus pub/sub."""

    def __init__(self) -> None:
        self.data: dict[str, bytes] = {}
        self.calls: list[tuple[object, ...]] = []
        self.generation = 0

    async def get(self, key: str) -> bytes | None:
        self.calls.append(("get", key))
        if key == GENERATION_KEY:
            return None if self.generation == 0 else str(self.generation).encode()
        return self.data.get(key)

    async def set(self, key: str, value: bytes, ex: int | None = None) -> bool:
        self.calls.append(("set", key, ex))
        self.data[key] = value
        return True

    async def incr(self, key: str) -> int:
        self.calls.append(("incr", key))
        self.generation += 1
        return self.generation

    async def delete(self, *keys: str) -> int:
        self.calls.append(("delete", *keys))
        for key in keys:
            self.data.pop(key, None)
        return 1

    async def publish(self, channel: str, message: str) -> int:
        self.calls.append(("publish", channel, message))
        return 1

    async def smembers(self, key: str):
        # Invalidation must never enumerate the cache's key space.
        raise AssertionError(f"unexpected smembers on {key}")

    async def scan_iter(self, match: str | None = None):
        raise AssertionError("unexpected scan_iter")


@pytest.mark.asyncio
async def test_memory_copy_serves_repeat_reads_without_redis():
    redis = StubRedis()
    writer = ResponseCache(redis)
    await writer.set("catalog:one", b'{"v":1}')

    reader = ResponseCache(redis)
    assert await reader.get("catalog:one") == {"v": 1}
    first_gets = [call for call in redis.calls if call[0] == "get"]
    assert len(first_gets) == 1

    assert await reader.get("catalog:one") == {"v": 1}
    assert [call for call in redis.calls if call[0] == "get"] == first_gets


@pytest.mark.asyncio
async def test_write_uses_one_redis_round_trip():
    redis = StubRedis()
    cache = ResponseCache(redis)
    await cache.set("catalog:two", b'{"v":2}', ttl=60)

    assert redis.calls == [("set", "catalog:two", 60)]


@pytest.mark.asyncio
async def test_invalidate_bumps_one_counter_instead_of_tracking_keys():
    redis = StubRedis()
    cache = ResponseCache(redis)
    await cache.set("catalog:three", b'{"v":3}')
    assert await cache.get("catalog:three") == {"v": 3}

    await cache.clear_prefix()

    # One INCR retires every entry, one publish drops other workers' copies,
    # and nothing enumerates or tracks the key space.
    assert "catalog:three" not in cache.memory
    assert ("incr", GENERATION_KEY) in redis.calls
    assert ("publish", INVALIDATION_CHANNEL, CACHE_PREFIX) in redis.calls


@pytest.mark.asyncio
async def test_keys_change_after_invalidation():
    redis = StubRedis()
    cache = ResponseCache(redis)

    class Url:
        class url:
            path = "/api/v1/products"
            query = "page=1"

    first = await cache.key_for("list_products", Url())
    await cache.set(first, b'{"v":1}')
    await cache.clear_prefix()
    # clear_prefix forces an immediate re-read of the generation.
    second = await cache.key_for("list_products", Url())

    assert first != second
    assert second.endswith(":list_products:/api/v1/products:page=1")


@pytest.mark.asyncio
async def test_memory_and_locks_stay_bounded_for_distinct_queries():
    cache = ResponseCache(None)
    for index in range(MAX_MEMORY_ENTRIES * 3):
        await cache.set(f"catalog:{index}", b"{}")
        cache.fetch_lock(f"catalog:{index}")

    assert len(cache.memory) <= MAX_MEMORY_ENTRIES
    assert len(cache.fetch_locks) <= MAX_MEMORY_ENTRIES


@pytest.mark.asyncio
async def test_corrupt_cached_payload_is_treated_as_a_miss():
    cache = ResponseCache(None)
    cache.memory["catalog:broken"] = (float("inf"), b"{not json")

    assert await cache.get("catalog:broken") is None
    assert "catalog:broken" not in cache.memory
