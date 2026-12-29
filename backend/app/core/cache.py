"""Small read-through cache for public catalog responses.

Redis is used when configured (compose/staging/production). A short-lived
process-local copy sits in front of it: the API normally runs in a different
region from Neon and Upstash, where every network round trip costs ~100-150ms.
Serving repeat reads from memory removes those round trips entirely. Redis is
still the source of truth between workers, and a pub/sub message invalidates
every worker's local copy as soon as an admin edit clears the catalog.

Cache keys carry a shared generation counter instead of being tracked in a
registry set. Invalidation increments the counter once, so every cached entry
is retired in a single round trip; old values simply expire. Nothing ever
enumerates the keys it has produced, which keeps both Redis memory and the
invalidation cost independent of how many distinct query strings visitors
have asked for (faceted catalog links and free-text searches are unbounded).
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import Awaitable, Callable
from functools import wraps
from typing import Any

from fastapi import Request
from fastapi.encoders import jsonable_encoder
from redis.asyncio import Redis

CACHE_PREFIX = "catalog:"
GENERATION_KEY = "catalog:generation"
INVALIDATION_CHANNEL = "catalog:invalidate"
# Every catalogue or stock change retires the generation, and so does a deploy,
# so entries can live for hours. That lets the free database sleep between
# orders instead of being woken every five minutes to re-read the same pieces.
DEFAULT_TTL = 6 * 60 * 60
# Free-text searches and odd filters: any number of different ones can be
# asked for, so they leave Redis quickly.
RARE_TTL = 300
COMMON_PARAMS = {"sort", "page", "page_size", "featured"}
# How long a worker trusts its own copy before looking at Redis again, in case
# it missed an invalidation message.
MEMORY_TTL = 300
# Bounds on per-process state. Arbitrary user searches ("?term=…") must not be
# able to grow either the value cache or the lock registry without limit.
MAX_MEMORY_ENTRIES = 512
# How long a worker reuses its knowledge of the shared generation before
# re-reading it. Local copies are still dropped immediately by pub/sub.
GENERATION_REFRESH_SECONDS = 2.0


class ResponseCache:
    def __init__(self, redis: Redis | None) -> None:
        self.redis = redis
        self.memory: dict[str, tuple[float, bytes]] = {}
        self.lock = asyncio.Lock()
        # Per-key fetch locks stop every concurrent request in one worker from
        # re-querying Postgres when a hot key expires (the thundering herd).
        self.fetch_locks: dict[str, asyncio.Lock] = {}
        self.hits = 0
        self.misses = 0
        self._generation = ""
        self._generation_read_at = 0.0
        # An invalidation Redis could not take: made good before the next read.
        self._owes_bump = False
        self._invalidation_task: asyncio.Task[None] | None = None

    async def generation(self) -> str:
        """The shared cache generation, bumped once per catalog invalidation."""
        if self.redis is None:
            return ""
        now = time.monotonic()
        if now - self._generation_read_at < GENERATION_REFRESH_SECONDS:
            return self._generation
        try:
            if self._owes_bump:
                await self.redis.incr(GENERATION_KEY)
                self._owes_bump = False
            value = await self.redis.get(GENERATION_KEY)
        except Exception:
            # Keep the last known generation; an unreachable Redis must not
            # turn a cache outage into an application error.
            return self._generation
        if value is None:
            self._generation = "0"
        elif isinstance(value, bytes):
            self._generation = value.decode()
        else:
            self._generation = str(value)
        self._generation_read_at = now
        return self._generation

    async def key_for(self, handler_name: str, request: Request) -> str:
        """A cache key scoped to the current generation of the catalog."""
        generation = await self.generation()
        return f"{CACHE_PREFIX}{generation}:{handler_name}:{request.url.path}:{request.url.query}"

    def _remember(self, key: str, payload: bytes | str, ttl: int) -> None:
        value = payload.encode() if isinstance(payload, str) else payload
        if key not in self.memory and len(self.memory) >= MAX_MEMORY_ENTRIES:
            self._prune()
        self.memory[key] = (time.time() + min(ttl, MEMORY_TTL), value)

    def _prune(self) -> None:
        """Drop expired entries, then the soonest-expiring ones, to stay bounded."""
        now = time.time()
        for key in [key for key, (expiry, _) in self.memory.items() if expiry <= now]:
            self.memory.pop(key, None)
        while len(self.memory) >= MAX_MEMORY_ENTRIES:
            oldest = min(self.memory, key=lambda key: self.memory[key][0])
            self.memory.pop(oldest, None)

    def _forget(self, prefix: str = CACHE_PREFIX) -> None:
        for key in [key for key in self.memory if key.startswith(prefix)]:
            self.memory.pop(key, None)

    def fetch_lock(self, key: str) -> asyncio.Lock:
        """Serialise refills of one key inside this process."""
        lock = self.fetch_locks.get(key)
        if lock is not None:
            return lock
        if len(self.fetch_locks) >= MAX_MEMORY_ENTRIES:
            # Only unlocked entries are safe to drop; a lock that is held is
            # still serialising a refill for another request.
            for candidate, existing in list(self.fetch_locks.items()):
                if not existing.locked():
                    self.fetch_locks.pop(candidate, None)
        return self.fetch_locks.setdefault(key, asyncio.Lock())

    async def acquire_stampede_lock(self, key: str, ttl: int = 5) -> bool:
        """Claim the right to refill a key across workers, using Redis NX."""
        if self.redis is None:
            return True
        try:
            return bool(await self.redis.set(f"{key}:lock", "1", nx=True, ex=ttl))
        except Exception:
            return True

    async def release_stampede_lock(self, key: str) -> None:
        if self.redis is None:
            return
        try:
            await self.redis.delete(f"{key}:lock")
        except Exception:
            pass

    async def get(self, key: str) -> Any | None:
        entry = self.memory.get(key)
        if entry is not None:
            expires_at, payload = entry
            if expires_at > time.time():
                self.hits += 1
                try:
                    return json.loads(payload)
                except json.JSONDecodeError:
                    # A truncated value must behave like a miss, never a 500.
                    self.memory.pop(key, None)
            else:
                self.memory.pop(key, None)

        payload = None
        if self.redis is not None:
            try:
                payload = await self.redis.get(key)
            except Exception:
                payload = None

        if payload is None:
            self.misses += 1
            return None

        try:
            value = json.loads(payload)
        except json.JSONDecodeError:
            self.misses += 1
            return None
        self.hits += 1
        self._remember(key, payload, DEFAULT_TTL)
        return value

    async def set(self, key: str, payload: bytes, ttl: int = DEFAULT_TTL) -> None:
        self._remember(key, payload, ttl)
        if self.redis is None:
            return
        try:
            await self.redis.set(key, payload, ex=ttl)
        except Exception:
            pass

    async def clear_prefix(self, prefix: str = CACHE_PREFIX) -> None:
        """Retire every cached entry: one counter bump, no key enumeration."""
        self._forget(prefix)
        if self.redis is None:
            return
        try:
            await self.redis.incr(GENERATION_KEY)
        except Exception:
            self._owes_bump = True
        finally:
            # Re-read the new generation on the next request instead of
            # serving this worker's stale copy until the refresh window ends.
            self._generation_read_at = 0.0
        try:
            # Tell every worker to drop its memory copy, even if the bump
            # above failed.
            await self.redis.publish(INVALIDATION_CHANNEL, prefix)
        except Exception:
            pass

    async def start(self) -> None:
        """Listen for cross-worker invalidations. Safe to call more than once."""
        if self.redis is None or self._invalidation_task is not None:
            return
        self._invalidation_task = asyncio.create_task(self._listen())

    async def close(self) -> None:
        task = self._invalidation_task
        if task is None:
            return
        self._invalidation_task = None
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)

    async def _listen(self) -> None:
        while True:
            pubsub = None
            try:
                pubsub = self.redis.pubsub()
                await pubsub.subscribe(INVALIDATION_CHANNEL)
                async for message in pubsub.listen():
                    if message.get("type") != "message":
                        continue
                    data = message.get("data")
                    prefix = data.decode() if isinstance(data, bytes) else str(data)
                    if prefix.startswith(CACHE_PREFIX):
                        self._forget(prefix)
                        self._generation_read_at = 0.0
            except asyncio.CancelledError:
                raise
            except Exception:
                await asyncio.sleep(1)
            finally:
                if pubsub is not None:
                    try:
                        await pubsub.close()
                    except Exception:
                        pass


def cache_for(request: Request) -> ResponseCache:
    cache: ResponseCache | None = getattr(request.app.state, "catalog_cache", None)
    if cache is None:
        cache = ResponseCache(getattr(request.app.state, "redis", None))
        request.app.state.catalog_cache = cache
    return cache


def cached(ttl: int = DEFAULT_TTL):
    """Cache a public GET handler by its query string."""

    def decorate(handler: Callable[..., Awaitable[Any]]):
        @wraps(handler)
        async def wrapper(request: Request, *args: Any, **kwargs: Any) -> Any:
            cache = cache_for(request)
            key = await cache.key_for(handler.__name__, request)
            hit = await cache.get(key)
            if hit is not None:
                return hit

            async with cache.fetch_lock(key):
                # Another request may have filled the key while we waited.
                hit = await cache.get(key)
                if hit is not None:
                    return hit
                acquired = await cache.acquire_stampede_lock(key)
                if not acquired:
                    # Another worker owns the refill. Give it a moment, then
                    # serve fresh data if available instead of hammering DB.
                    await asyncio.sleep(0.05)
                    hit = await cache.get(key)
                    if hit is not None:
                        return hit
                try:
                    value = await handler(request, *args, **kwargs)
                finally:
                    if acquired:
                        await cache.release_stampede_lock(key)
                payload = json.dumps(jsonable_encoder(value), separators=(",", ":")).encode()
                common = COMMON_PARAMS.issuperset(request.query_params)
                await cache.set(key, payload, ttl if common else min(ttl, RARE_TTL))
                return value

        return wrapper

    return decorate


async def invalidate_catalog(request: Request) -> None:
    await cache_for(request).clear_prefix()
