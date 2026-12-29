"""Scheduled database retention: `python -m app.maintenance`.

Tables that grow without bound are a slow outage. This module enforces the
retention windows in ``Settings`` by deleting in small committed batches, which
keeps each transaction short, keeps locks off the hot path and lets the job be
interrupted (and re-run) at any point: it is idempotent by construction because
each batch re-evaluates its own predicate.

What is deliberately *never* deleted here:

* ``orders``, ``order_items`` and ``payments`` — financial and fulfilment
  records with statutory retention requirements.
* ``inventory_adjustments`` — the stock ledger those orders depend on.
* ``users``, ``addresses`` — account data, removed only by an explicit
  account-deletion request.

``admin_audit_log`` is retained for ``AUDIT_LOG_RETENTION_DAYS`` (730 by
default) because it is the security evidence trail; shorten it only with a
documented policy decision.

Run it from cron/systemd/Task Scheduler, or with the Compose ``jobs`` profile:

    docker compose --profile jobs run --rm maintenance
    docker compose --profile jobs run --rm maintenance python -m app.maintenance --dry-run
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import sys
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings, get_settings
from app.db.session import SessionFactory
from app.models import (
    AdminAuditLog,
    AnalyticsEvent,
    Cart,
    ContactMessage,
    EmailOutbox,
    InventoryReservation,
    ProductVariant,
    RefreshSession,
)

logger = logging.getLogger("crewww.maintenance")


@dataclass(frozen=True)
class PurgeResult:
    table: str
    matched: int
    deleted: int
    cutoff: str
    batches: int


async def purge_before(
    session: AsyncSession,
    model: Any,
    column: Any,
    cutoff: datetime,
    *,
    batch_size: int,
    max_batches: int,
    dry_run: bool,
    extra: Any | None = None,
) -> PurgeResult:
    """Delete rows older than ``cutoff`` in bounded, committed batches."""
    table = model.__tablename__
    predicate = column < cutoff
    if extra is not None:
        predicate = predicate & extra
    deleted = 0
    batches = 0
    if dry_run:
        matched = int(
            await session.scalar(select(func.count()).select_from(model).where(predicate)) or 0
        )
        return PurgeResult(table, matched, 0, cutoff.isoformat(), 0)
    while batches < max_batches:
        # The id subquery keeps the DELETE index-driven: Postgres only ever
        # touches `batch_size` rows and never holds a long table lock.
        ids = select(model.id).where(predicate).limit(batch_size)
        result = await session.execute(delete(model).where(model.id.in_(ids)))
        await session.commit()
        removed = int(result.rowcount or 0)
        deleted += removed
        batches += 1
        if removed < batch_size:
            break
    return PurgeResult(table, deleted, deleted, cutoff.isoformat(), batches)


async def expire_inventory_holds(session: AsyncSession, *, dry_run: bool) -> PurgeResult:
    """Release stock held by checkouts that never completed.

    Only ``held`` reservations (stock not yet committed) past their expiry are
    touched. Each one returns its quantity to ``variant.stock_quantity`` and
    is marked ``expired``. The predicate makes re-runs safe; row locks prevent
    a concurrent cancellation from releasing the same stock twice. Committed
    reservations are released only by order cancellation.
    """
    now = datetime.now(UTC)
    predicate = (InventoryReservation.status == "held") & (InventoryReservation.expires_at < now)
    table = InventoryReservation.__tablename__
    if dry_run:
        count = int(
            await session.scalar(
                select(func.count()).select_from(InventoryReservation).where(predicate)
            )
            or 0
        )
        return PurgeResult(table, count, 0, now.isoformat(), 0)
    reservations = (
        await session.scalars(
            select(InventoryReservation)
            .where(predicate)
            # The stock below is locked in this order: by id, as checkout does.
            .order_by(InventoryReservation.variant_id)
            .with_for_update()
        )
    ).all()
    released = 0
    for reservation in reservations:
        variant = await session.scalar(
            select(ProductVariant)
            .where(ProductVariant.id == reservation.variant_id)
            .with_for_update()
        )
        if variant is not None:
            variant.stock_quantity += reservation.quantity
        reservation.status = "expired"
        released += 1
    await session.commit()
    return PurgeResult(table, released, 0, now.isoformat(), 1)


async def run(
    settings: Settings,
    *,
    dry_run: bool = False,
    only: set[str] | None = None,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    tasks: list[tuple[str, Any]] = [
        (
            "analytics_events",
            (
                AnalyticsEvent,
                AnalyticsEvent.created_at,
                now - timedelta(days=settings.analytics_retention_days),
                None,
            ),
        ),
        (
            "guest_carts",
            (
                Cart,
                Cart.updated_at,
                now - timedelta(days=settings.guest_cart_retention_days),
                Cart.user_id.is_(None),
            ),
        ),
        (
            "contact_messages",
            (
                ContactMessage,
                ContactMessage.created_at,
                now - timedelta(days=settings.contact_retention_days),
                None,
            ),
        ),
        (
            "refresh_sessions",
            (
                RefreshSession,
                RefreshSession.expires_at,
                now,
                None,
            ),
        ),
        (
            "admin_audit_log",
            (
                AdminAuditLog,
                AdminAuditLog.created_at,
                now - timedelta(days=settings.audit_log_retention_days),
                None,
            ),
        ),
        (
            "email_outbox",
            (
                EmailOutbox,
                EmailOutbox.created_at,
                now - timedelta(days=settings.outbox_retention_days),
                EmailOutbox.status != "pending",
            ),
        ),
    ]

    results: list[PurgeResult] = []
    factory = session_factory or SessionFactory
    async with factory() as session:
        for name, (model, column, cutoff, extra) in tasks:
            if only and name not in only:
                continue
            try:
                results.append(
                    await purge_before(
                        session,
                        model,
                        column,
                        cutoff,
                        batch_size=settings.maintenance_batch_size,
                        max_batches=settings.maintenance_max_batches,
                        dry_run=dry_run,
                        extra=extra,
                    )
                )
            except Exception:
                # One failing table must not block the others; the job is
                # re-runnable and the failure is reported.
                await session.rollback()
                logger.exception("retention_failed table=%s", name)
        if not only or "inventory_reservations" in only:
            try:
                results.append(await expire_inventory_holds(session, dry_run=dry_run))
            except Exception:
                await session.rollback()
                logger.exception("retention_failed table=inventory_reservations")

    summary = {
        "generated_at": now.isoformat(),
        "dry_run": dry_run,
        "settings": {
            "analytics_retention_days": settings.analytics_retention_days,
            "guest_cart_retention_days": settings.guest_cart_retention_days,
            "contact_retention_days": settings.contact_retention_days,
            "audit_log_retention_days": settings.audit_log_retention_days,
            "outbox_retention_days": settings.outbox_retention_days,
            "batch_size": settings.maintenance_batch_size,
            "max_batches": settings.maintenance_max_batches,
        },
        "tables": [
            {
                "table": result.table,
                "matched": result.matched,
                "deleted": result.deleted,
                "cutoff": result.cutoff,
                "batches": result.batches,
            }
            for result in results
        ],
        "total_deleted": sum(result.deleted for result in results),
    }
    logger.info(
        "retention_complete dry_run=%s rows=%s tables=%s",
        dry_run,
        summary["total_deleted"],
        ",".join(
            f"{result.table}:{result.matched if dry_run else result.deleted}" for result in results
        ),
    )
    return summary


class DailyCleanup:
    """Runs the retention job once a day inside the API.

    MAINTENANCE_SCHEDULE decides what it does: ``dry-run`` (the default) only
    counts and logs, ``on`` deletes. With Redis, a day's run is claimed first,
    so restarts and extra instances never repeat it.
    """

    KEY = "maintenance:claimed"

    def __init__(
        self,
        settings: Settings,
        sessions: async_sessionmaker[AsyncSession],
        redis: Redis | None,
        *,
        first_after: float = 600,
        every: float = 86400,
    ) -> None:
        self._settings, self._sessions, self._redis = settings, sessions, redis
        self._first_after, self._every = first_after, every
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        if self._settings.maintenance_schedule != "off":
            self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
            self._task = None

    async def once(self) -> dict[str, Any] | None:
        """One run, or None when today's was already claimed."""
        if self._redis is not None and not await self._redis.set(
            self.KEY, datetime.now(UTC).isoformat(), nx=True, ex=int(self._every * 0.95)
        ):
            return None
        return await run(
            self._settings,
            dry_run=self._settings.maintenance_schedule != "on",
            session_factory=self._sessions,
        )

    async def _loop(self) -> None:
        await asyncio.sleep(self._first_after)
        while True:
            try:
                await self.once()
            except Exception:
                logger.exception("scheduled_cleanup_failed")
            await asyncio.sleep(self._every)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Delete expired rows in bounded batches.")
    parser.add_argument(
        "--dry-run", action="store_true", help="count what would be deleted, change nothing"
    )
    parser.add_argument(
        "--only",
        default="",
        help="comma-separated table names (analytics_events, guest_carts, ...)",
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    only = {name.strip() for name in args.only.split(",") if name.strip()} or None
    summary = asyncio.run(run(get_settings(), dry_run=args.dry_run, only=only))
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
