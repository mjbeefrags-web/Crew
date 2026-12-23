"""Emails that must not get lost.

A message is written to ``email_outbox`` in the same transaction as the thing
it is about (an order, a contact message), so either both exist or neither.
It is sent right after the response; when that fails, ``OutboxWorker`` tries
again with growing pauses for about a day, then marks it ``failed`` and tells
the DevOps channel. The owner's system page shows the counts.

The worker never polls an idle database: it sleeps until the next retry is
due or until a new failure wakes it, so a sleeping Neon database stays asleep.

Password reset links are not queued: they are secrets, and the customer simply
asks for another one.
"""

import asyncio
import logging
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import FastAPI
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.integrations import discord
from app.integrations.email import ConsoleEmailProvider, EmailMessage, EmailProvider, mask
from app.models import EmailOutbox

logger = logging.getLogger("crewww.outbox")

# Pause after each failed try. One more failure after the last pause is final.
RETRY_AFTER = tuple(timedelta(minutes=m) for m in (1, 5, 15, 60, 180, 360, 720))
# A send that has not reported back by now died with its process.
LEASE = timedelta(minutes=5)
Sessions = async_sessionmaker[AsyncSession]


def queue(session: AsyncSession, event: str, recipient: str, message: EmailMessage) -> EmailOutbox:
    """Add a message to the caller's transaction. Send it with ``deliver`` after the commit."""
    row = EmailOutbox(
        event=event,
        recipient=recipient,
        payload={
            "subject": message.subject,
            "text": message.text,
            "html": message.html,
            "action_url": message.action_url,
        },
        next_attempt_at=datetime.now(UTC),
    )
    session.add(row)
    return row


async def _send_one(
    sessions: Sessions, row_id: UUID, provider: EmailProvider, settings: Settings
) -> bool:
    """Claim one due message and try it once. True when nothing is left to retry."""
    now = datetime.now(UTC)
    async with sessions() as session:
        # The claim is one statement, so two processes never send the same row.
        claimed = await session.execute(
            update(EmailOutbox)
            .where(
                EmailOutbox.id == row_id,
                EmailOutbox.status == "pending",
                EmailOutbox.next_attempt_at <= now,
            )
            .values(next_attempt_at=now + LEASE, attempts=EmailOutbox.attempts + 1)
            .execution_options(synchronize_session=False)
        )
        await session.commit()
        if claimed.rowcount != 1:
            return True
        row = await session.get(EmailOutbox, row_id)
        if row is None or row.payload is None:
            return True
        event, recipient, attempts = row.event, row.recipient, row.attempts
        message = EmailMessage(**row.payload)
    changes: dict[str, Any]
    try:
        await provider.send(event, recipient, message)
    except Exception as exc:
        changes = {"last_error": type(exc).__name__[:100]}
        if attempts > len(RETRY_AFTER):
            changes["status"] = "failed"
        else:
            changes["next_attempt_at"] = datetime.now(UTC) + RETRY_AFTER[attempts - 1]
        logger.warning(
            "outbox_send_failed event=%s recipient=%s attempt=%s", event, mask(recipient), attempts
        )
    else:
        # The console provider delivers nothing: say so instead of "sent". The
        # text (names, addresses) is not kept once it has served its purpose.
        delivered = not isinstance(provider, ConsoleEmailProvider)
        changes = {
            "status": "sent" if delivered else "skipped",
            "sent_at": datetime.now(UTC) if delivered else None,
            "payload": None,
            "last_error": "",
        }
    async with sessions() as session:
        await session.execute(
            update(EmailOutbox)
            .where(EmailOutbox.id == row_id)
            .values(**changes)
            .execution_options(synchronize_session=False)
        )
        await session.commit()
    if changes.get("status") == "failed":
        discord.notify(
            settings,
            "Email not delivered",
            [f"`{event}` was tried {attempts} times. Last error: {changes['last_error']}."],
            discord.RED,
            channel="devops",
            once_per=f"email-failed:{event}",
        )
    return "status" in changes


async def deliver(
    app: FastAPI, rows: Iterable[EmailOutbox], provider: EmailProvider, settings: Settings
) -> None:
    """The first try, as a background task after the response. Never raises."""
    for row_id in [row.id for row in rows]:
        try:
            done = await _send_one(app.state.session_factory, row_id, provider, settings)
        except Exception:
            logger.warning("outbox_deliver_failed", exc_info=True)
            done = False
        worker = getattr(app.state, "outbox", None)
        if not done and worker is not None:
            worker.wake()


class OutboxWorker:
    """Retries what the first try could not deliver."""

    def __init__(self, sessions: Sessions, provider: EmailProvider, settings: Settings) -> None:
        self._sessions, self._provider, self._settings = sessions, provider, settings
        self._wake = asyncio.Event()
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        if self._task is None:
            return
        self._task.cancel()
        await asyncio.gather(self._task, return_exceptions=True)
        self._task = None

    def wake(self) -> None:
        self._wake.set()

    async def drain(self) -> float | None:
        """Send everything due; the seconds until the next retry, or None when there is none."""
        while True:
            async with self._sessions() as session:
                due = (
                    await session.scalars(
                        select(EmailOutbox.id)
                        .where(
                            EmailOutbox.status == "pending",
                            EmailOutbox.next_attempt_at <= datetime.now(UTC),
                        )
                        .order_by(EmailOutbox.next_attempt_at)
                        .limit(20)
                    )
                ).all()
            if not due:
                break
            for row_id in due:
                await _send_one(self._sessions, row_id, self._provider, self._settings)
        async with self._sessions() as session:
            upcoming = await session.scalar(
                select(func.min(EmailOutbox.next_attempt_at)).where(EmailOutbox.status == "pending")
            )
        if upcoming is None:
            return None
        if upcoming.tzinfo is None:  # SQLite drops the zone
            upcoming = upcoming.replace(tzinfo=UTC)
        return max(1.0, (upcoming - datetime.now(UTC)).total_seconds())

    async def _run(self) -> None:
        while True:
            self._wake.clear()
            try:
                pause = await self.drain()
            except Exception:
                logger.warning("outbox_worker_failed", exc_info=True)
                pause = 300.0
            try:
                await asyncio.wait_for(self._wake.wait(), timeout=pause)
            except TimeoutError:
                pass


async def summary(session: AsyncSession) -> dict[str, int]:
    """How many messages are in each state, for the owner's system page."""
    rows = await session.execute(
        select(EmailOutbox.status, func.count()).group_by(EmailOutbox.status)
    )
    counts = {"pending": 0, "sent": 0, "skipped": 0, "failed": 0}
    counts.update({status: count for status, count in rows.all()})
    return counts
