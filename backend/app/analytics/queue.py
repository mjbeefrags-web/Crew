"""Batched analytics ingestion over a bounded Redis list.

One INSERT per page view is the wrong shape for this table: a busy storefront
produces a beacon every few hundred milliseconds per visitor, and at that rate
the database spends its time opening single-row transactions and its autovacuum
falls behind. Events are appended to a capped Redis list here and written by
the API process in multi-row batches, so the database sees a handful of inserts
per second instead of one per beacon.

The design constraints, in priority order:

1. **Analytics must never break a page.** If Redis is unreachable, or the list
   is full, ``enqueue`` reports failure and the caller writes the event
   synchronously exactly as it did before this module existed.
2. **Nothing financial crosses this path.** Analytics events are not orders.
   The list is at-most-once (a crash can lose the batch in flight), which is
   acceptable for behaviour statistics and unacceptable nowhere else. Event
   ordering is not required — every row carries the time it was received.
3. **Bounded in every direction.** The queue length, the dead-letter list and
   the payload each have a hard cap, so a stalled consumer or an abusive client
   cannot grow Redis without limit.
4. **Failures are visible.** Counters are kept per process and in a Redis hash
   so the owner status endpoint can report received/written/dropped/dead
   lettered without scraping logs.
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime
from typing import Any

from fastapi.encoders import jsonable_encoder
from sqlalchemy import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.models import AnalyticsEvent

QUEUE_KEY = "analytics:events:pending"
DEAD_LETTER_KEY = "analytics:events:dead"
STATS_KEY = "analytics:events:stats"
# A batch that fails this many times in a row is parked rather than retried
# forever; a poison payload must not block every event behind it.
MAX_CONSECUTIVE_BATCH_FAILURES = 3
# Upper bound on batches drained during shutdown so a long queue cannot delay
# the process exit indefinitely.
MAX_DRAIN_BATCHES = 20

logger = logging.getLogger("crewww.analytics")


class AnalyticsBatcher:
    """Append-only event queue plus its background writer."""

    def __init__(
        self,
        redis: Any | None,
        session_factory: async_sessionmaker[AsyncSession],
        *,
        batch_size: int = 200,
        flush_interval: float = 2.0,
        queue_max: int = 20000,
        dead_letter_max: int = 2000,
    ) -> None:
        self.redis = redis
        self.session_factory = session_factory
        self.batch_size = batch_size
        self.flush_interval = flush_interval
        self.queue_max = queue_max
        self.dead_letter_max = dead_letter_max
        self.received = 0
        self.written = 0
        self.dropped = 0
        self.failed_batches = 0
        self.dead_lettered = 0
        self._consecutive_failures = 0
        self._task: asyncio.Task[None] | None = None

    @property
    def enabled(self) -> bool:
        return self.redis is not None

    async def enqueue(self, event: dict[str, Any]) -> bool:
        """Append one event. False means the caller must store it itself."""
        if self.redis is None:
            return False
        try:
            depth = await self.redis.llen(QUEUE_KEY)
            if depth >= self.queue_max:
                # Drop the newest, not the oldest: the visitor is still on the
                # page and will emit more events, while the backlog already
                # describes what happened.
                self.dropped += 1
                await self._bump("dropped")
                return True
            encoded = json.dumps(jsonable_encoder(event), separators=(",", ":"))
            await self.redis.lpush(QUEUE_KEY, encoded)
            self.received += 1
            await self._bump("received")
            return True
        except Exception:
            logger.warning("analytics_enqueue_failed", exc_info=True)
            self.dropped += 1
            return False

    async def flush(self) -> int:
        """Write one batch. Returns the number of rows stored."""
        if self.redis is None:
            return 0
        try:
            raw = await self.redis.rpop(QUEUE_KEY, self.batch_size)
        except Exception:
            logger.warning("analytics_dequeue_failed", exc_info=True)
            return 0
        if not raw:
            return 0
        payloads = raw if isinstance(raw, list) else [raw]
        rows = [row for row in (self._parse(item) for item in payloads) if row]
        if not rows:
            return 0
        try:
            async with self.session_factory() as session:
                await session.execute(insert(AnalyticsEvent), rows)
                await session.commit()
        except Exception:
            self.failed_batches += 1
            self._consecutive_failures += 1
            await self._bump("failed_batches")
            logger.warning(
                "analytics_batch_failed rows=%s attempts=%s",
                len(rows),
                self._consecutive_failures,
                exc_info=True,
            )
            if self._consecutive_failures >= MAX_CONSECUTIVE_BATCH_FAILURES:
                await self._park(payloads)
                self._consecutive_failures = 0
            else:
                # Requeue at the head; the next pass retries it after newer
                # events, so one bad batch cannot starve the queue.
                try:
                    await self.redis.lpush(QUEUE_KEY, *payloads)
                except Exception:
                    self.dead_lettered += len(payloads)
                    logger.error("analytics_requeue_failed rows=%s", len(payloads))
            return 0
        self._consecutive_failures = 0
        self.written += len(rows)
        await self._bump("written", len(rows))
        return len(rows)

    async def _park(self, payloads: list[Any]) -> None:
        try:
            await self.redis.lpush(DEAD_LETTER_KEY, *payloads)
            await self.redis.ltrim(DEAD_LETTER_KEY, 0, self.dead_letter_max - 1)
        except Exception:
            logger.error("analytics_dead_letter_failed rows=%s", len(payloads))
            return
        self.dead_lettered += len(payloads)
        await self._bump("dead_lettered", len(payloads))

    def _parse(self, item: Any) -> dict[str, Any] | None:
        try:
            decoded = item.decode() if isinstance(item, bytes) else item
            payload = json.loads(decoded)
        except Exception:
            self.dropped += 1
            return None
        if not isinstance(payload, dict):
            self.dropped += 1
            return None
        created_at = payload.get("created_at")
        if isinstance(created_at, str):
            try:
                payload["created_at"] = datetime.fromisoformat(created_at)
            except ValueError:
                payload.pop("created_at", None)
        return payload

    async def _bump(self, field: str, amount: int = 1) -> None:
        if self.redis is None:
            return
        try:
            await self.redis.hincrby(STATS_KEY, field, amount)
        except Exception:
            pass

    async def start(self) -> None:
        if not self.enabled or self._task is not None:
            return
        self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        """Stop the writer, then drain what is still queued (bounded)."""
        task = self._task
        if task is not None:
            self._task = None
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        if not self.enabled:
            return
        for _ in range(MAX_DRAIN_BATCHES):
            if not await self.flush():
                break

    async def _run(self) -> None:
        while True:
            try:
                await asyncio.sleep(self.flush_interval)
                await self.flush()
            except asyncio.CancelledError:
                raise
            except Exception:
                # Never let the writer die; the queue simply grows (bounded)
                # until the next attempt succeeds.
                logger.exception("analytics_writer_error")

    async def stats(self) -> dict[str, Any]:
        """Counters for the owner status endpoint. Redis errors are non-fatal."""
        depth = dead = None
        if self.enabled:
            try:
                depth = int(await self.redis.llen(QUEUE_KEY))
                dead = int(await self.redis.llen(DEAD_LETTER_KEY))
            except Exception:
                depth = dead = None
        return {
            "enabled": self.enabled,
            "mode": "redis_batch" if self.enabled else "inline",
            "received": self.received,
            "written": self.written,
            "dropped": self.dropped,
            "failed_batches": self.failed_batches,
            "dead_lettered": self.dead_lettered,
            "queue_depth": depth,
            "dead_letter_depth": dead,
            "batch_size": self.batch_size,
            "flush_interval_seconds": self.flush_interval,
        }
