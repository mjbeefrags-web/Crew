"""Emails survive a mail server that is down, and never break the page."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db.base import Base
from app.integrations.email import ConsoleEmailProvider, get_email_provider
from app.integrations.outbox import RETRY_AFTER, OutboxWorker
from app.models import ContactMessage, EmailOutbox, NewsletterSubscription
from tests.test_api import create_product
from tests.test_courier_and_alerts import _with
from tests.test_order_emails import FailingEmail
from tests.test_order_fulfilment import _admin_headers, _make_order
from tests.test_phone_and_reset import CapturingEmail

CONTACT = {
    "name": "Mona",
    "email": "mona@example.com",
    "topic": "Sizing",
    "message": "Which size should I take?",
}


def use(client, provider) -> None:
    client._transport.app.dependency_overrides[get_email_provider] = lambda: provider


def worker(client, provider) -> OutboxWorker:
    return OutboxWorker(client._transport.app.state.test_sessions, provider, _with(client))


async def rows(client) -> list[EmailOutbox]:
    async with client._transport.app.state.test_sessions() as session:
        return list((await session.scalars(select(EmailOutbox))).all())


async def count(client, model) -> int:
    async with client._transport.app.state.test_sessions() as session:
        return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def make_due(client) -> None:
    async with client._transport.app.state.test_sessions() as session:
        await session.execute(
            update(EmailOutbox).values(next_attempt_at=datetime.now(UTC) - timedelta(seconds=1))
        )
        await session.commit()


async def test_forms_work_while_mail_is_down(client):
    use(client, FailingEmail())
    assert (await client.post("/api/v1/contact", json=CONTACT)).status_code == 202
    joined = await client.post("/api/v1/newsletter", json={"email": "fan@example.com"})
    assert joined.status_code == 202
    assert await count(client, ContactMessage) == 1
    assert await count(client, NewsletterSubscription) == 1
    waiting = await rows(client)
    assert {(r.status, r.attempts, r.last_error) for r in waiting} == {
        ("pending", 1, "EmailDeliveryError")
    }


async def test_a_failed_email_is_sent_once_mail_is_back(client):
    use(client, FailingEmail())
    product_id, _ = await create_product(client)
    await _make_order(client, product_id, "outbox-retry-00001")
    box = CapturingEmail()
    retry = worker(client, box)
    pause = await retry.drain()  # not due yet
    assert box.sent == [] and pause is not None and 30 < pause <= 60
    await make_due(client)
    assert await retry.drain() is None
    assert [event for event, _, _ in box.sent] == ["order_received"]
    await make_due(client)
    await retry.drain()
    assert len(box.sent) == 1
    (row,) = await rows(client)
    assert (row.status, row.payload) == ("sent", None)


async def test_the_running_worker_wakes_for_a_new_failure(client):
    use(client, FailingEmail())
    await client.post("/api/v1/newsletter", json={"email": "fan@example.com"})
    box = CapturingEmail()
    retry = worker(client, box)
    retry.start()
    await asyncio.sleep(0.05)
    assert box.sent == []
    await make_due(client)
    retry.wake()
    for _ in range(50):
        if box.sent:
            break
        await asyncio.sleep(0.02)
    await retry.stop()
    assert len(box.sent) == 1


async def test_it_gives_up_after_a_day_and_the_owner_can_see_it(client):
    use(client, FailingEmail())
    await client.post("/api/v1/newsletter", json={"email": "fan@example.com"})
    retry = worker(client, FailingEmail())
    for _ in RETRY_AFTER:
        await make_due(client)
        await retry.drain()
    (row,) = await rows(client)
    assert (row.status, row.attempts) == ("failed", len(RETRY_AFTER) + 1)
    status = await client.get("/api/admin/system/status", headers=await _admin_headers(client))
    assert status.status_code == 200
    assert status.json()["services"]["email"]["failed"] == 1
    assert "EMAIL_FAILED" in {w["code"] for w in status.json()["warnings"]}


async def test_two_workers_send_one_copy(client, tmp_path):
    # Their own connections, as two processes have. The shared in-memory one
    # would let one worker's rollback undo the other's claim.
    engines = [create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'mail.db'}") for _ in range(2)]
    async with engines[0].begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    makers = [async_sessionmaker(engine, expire_on_commit=False) for engine in engines]
    due = datetime.now(UTC) - timedelta(seconds=5)
    async with makers[0]() as session:
        for number in range(10):
            session.add(
                EmailOutbox(
                    event="x",
                    recipient=f"{number}@example.com",
                    payload={"subject": "Hello", "text": "Hello"},
                    next_attempt_at=due,
                )
            )
        await session.commit()
    box, settings = CapturingEmail(), _with(client)
    await asyncio.gather(*(OutboxWorker(maker, box, settings).drain() for maker in makers))
    assert sorted(to for _, to, _ in box.sent) == [f"{n}@example.com" for n in range(10)]
    for engine in engines:
        await engine.dispose()


async def test_console_mode_never_claims_to_have_sent(client):
    use(client, ConsoleEmailProvider())
    await client.post("/api/v1/contact", json=CONTACT)
    (row,) = await rows(client)
    assert (row.status, row.sent_at, row.payload) == ("skipped", None, None)


async def test_one_welcome_per_address(client):
    box = CapturingEmail()
    use(client, box)
    for email in ("fan@example.com", "FAN@example.com", "fan@example.com"):
        answer = await client.post("/api/v1/newsletter", json={"email": email})
        assert answer.status_code == 202
    assert len(box.sent) == 1


async def test_unsubscribe_link(client):
    box = CapturingEmail()
    use(client, box)
    await client.post("/api/v1/newsletter", json={"email": "fan@example.com"})
    token = box.sent[0][2].text.split("/unsubscribe#")[1].strip()
    bad = [f"{token[:-1]}{'A' if token[-1] != 'A' else 'B'}", "x", token.split(".")[0]]
    for wrong in bad:
        refused = await client.post("/api/v1/newsletter/unsubscribe", json={"token": wrong})
        assert refused.status_code == 404
    assert await count(client, NewsletterSubscription) == 1
    for _ in range(2):  # a second tap is fine
        done = await client.post("/api/v1/newsletter/unsubscribe", json={"token": token})
        assert done.status_code == 204
    assert await count(client, NewsletterSubscription) == 0


@pytest.mark.parametrize(
    ("settings", "expected"),
    [
        ({"owner_alert_email": "owner@example.com"}, ["owner@example.com"]),
        ({"email_from": "shop@example.com"}, ["shop@example.com"]),
        ({}, []),
    ],
)
async def test_the_owner_hears_about_each_order(client, settings, expected):
    box = CapturingEmail()
    use(client, box)
    _with(client, **settings)
    product_id, _ = await create_product(client)
    order = await _make_order(client, product_id, "outbox-owner-00001")
    alerts = [(to, m) for event, to, m in box.sent if event == "owner_new_order"]
    assert [to for to, _ in alerts] == expected
    for _, message in alerts:
        assert order["id"][:8].upper() in message.subject
        assert "Buyer One" in message.text and "12 Test Road" in message.text
