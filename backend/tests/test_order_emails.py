"""Order emails: one per customer-visible step, never blocking the order."""

from __future__ import annotations

import pytest

from app.integrations.email import EmailDeliveryError, get_email_provider
from app.integrations.order_email import money, reference
from tests.test_api import create_product
from tests.test_order_fulfilment import SHIPPING, _admin_headers, _make_order
from tests.test_phone_and_reset import CapturingEmail


class FailingEmail:
    async def send(self, event, recipient, message=None) -> None:
        raise EmailDeliveryError("SMTPServerDisconnected")


@pytest.fixture
def mailbox(client) -> CapturingEmail:
    box = CapturingEmail()
    client._transport.app.dependency_overrides[get_email_provider] = lambda: box
    return box


def test_money_and_reference_formats():
    assert money(100000, "EGP") == "EGP 1,000"
    assert money(12345, "EGP") == "EGP 123.45"

    class FakeOrder:
        id = "0a1b2c3d-4e5f-6789-abcd-ef0123456789"

    assert reference(FakeOrder()) == "0A1B2C3D"


async def test_checkout_sends_order_received(client, mailbox):
    product_id, _ = await create_product(client)
    order = await _make_order(client, product_id, "emails-received-0001")
    events = [(event, to) for event, to, _ in mailbox.sent]
    assert ("order_received", SHIPPING["email"]) in events
    message = next(m for e, _, m in mailbox.sent if e == "order_received")
    assert message is not None
    ref = order["id"].replace("-", "")[:8].upper()
    assert ref in message.subject
    assert "waiting for us to confirm" in message.text
    assert "12 Test Road" in message.text and "Cairo" in message.text
    assert "cash on delivery" in message.text
    assert message.action_url and message.action_url.endswith(f"/order/{order['id']}")


async def test_each_fulfilment_step_sends_its_email(client, mailbox):
    product_id, _ = await create_product(client)
    order = await _make_order(client, product_id, "emails-steps-000001")
    admin = await _admin_headers(client)
    for target, event, words in (
        ("processing", "order_confirmed", "is confirmed"),
        ("shipped", "order_out_for_delivery", "out for delivery"),
        ("delivered", "order_delivered", "was delivered"),
    ):
        changed = await client.patch(
            f"/api/v1/admin/orders/{order['id']}/status", json={"status": target}, headers=admin
        )
        assert changed.status_code == 200
        event_sent, to, message = mailbox.sent[-1]
        assert (event_sent, to) == (event, SHIPPING["email"])
        assert message is not None and words in message.subject


async def test_cancelled_order_sends_cancelled_email(client, mailbox):
    product_id, _ = await create_product(client)
    order = await _make_order(client, product_id, "emails-cancel-00001")
    admin = await _admin_headers(client)
    changed = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status", json={"status": "cancelled"}, headers=admin
    )
    assert changed.status_code == 200
    event, _, message = mailbox.sent[-1]
    assert event == "order_cancelled"
    assert message is not None and "Nothing was collected" in message.text


async def test_mail_failure_never_blocks_checkout_or_status(client):
    client._transport.app.dependency_overrides[get_email_provider] = lambda: FailingEmail()
    product_id, _ = await create_product(client)
    order = await _make_order(client, product_id, "emails-failing-0001")
    admin = await _admin_headers(client)
    changed = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status", json={"status": "processing"}, headers=admin
    )
    assert changed.status_code == 200
    assert changed.json()["status"] == "processing"
