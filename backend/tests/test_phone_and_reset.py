"""Checkout phone numbers and password reset by email."""

import smtplib
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from pydantic import SecretStr, ValidationError
from sqlalchemy import select

from app.core.config import Settings
from app.integrations.email import (
    ConsoleEmailProvider,
    EmailDeliveryError,
    EmailMessage,
    SmtpEmailProvider,
    build_email_provider,
    get_email_provider,
)
from app.models import Order, PasswordResetToken, RefreshSession
from app.schemas import ShippingIn
from tests.test_api import create_product, create_user

SHIPPING = {
    "first_name": "Buyer",
    "last_name": "One",
    "email": "buyer@example.com",
    "address_line1": "12 Test Road",
    "city": "Cairo",
    "country_code": "EG",
}


class CapturingEmail:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, EmailMessage | None]] = []

    async def send(self, event: str, recipient: str, message: EmailMessage | None = None) -> None:
        self.sent.append((event, recipient, message))


@pytest.fixture
def mailbox(client) -> CapturingEmail:
    box = CapturingEmail()
    client._transport.app.dependency_overrides[get_email_provider] = lambda: box
    return box


def token_from(message: EmailMessage) -> str:
    assert message.action_url
    return parse_qs(urlparse(message.action_url).query)["token"][0]


# --- phone -----------------------------------------------------------------


async def checkout(client, key: str, shipping: dict[str, str]):
    product_id, _ = await create_product(client)
    return await client.post(
        "/api/v1/checkout",
        headers={"Idempotency-Key": key},
        json={
            "lines": [
                {"product_id": str(product_id), "size": "M", "color": "Black", "quantity": 1}
            ],
            "shipping": shipping,
        },
    )


async def test_checkout_stores_the_phone_in_its_own_column(client):
    response = await checkout(
        client, "phone-test-000001", {**SHIPPING, "phone": "  +20 100 123 4567 "}
    )
    assert response.status_code == 201
    assert response.json()["phone"] == "+20 100 123 4567"

    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        order = await session.scalar(select(Order))
        assert order is not None
        assert order.phone == "+20 100 123 4567"
        assert "phone" not in order.shipping_address


async def test_checkout_without_a_phone_still_works_for_older_clients(client):
    response = await checkout(client, "phone-test-000002", SHIPPING)
    assert response.status_code == 201
    assert response.json()["phone"] == ""


@pytest.mark.parametrize("value", ["12345", "call me", "+20 100 123 4567 890 12", "0100-abc-4567"])
def test_implausible_phone_numbers_are_refused(value):
    with pytest.raises(ValidationError):
        ShippingIn(**SHIPPING, phone=value)


@pytest.mark.parametrize("value", ["01001234567", "+201001234567", "(02) 2345-6789"])
def test_ordinary_phone_numbers_are_accepted(value):
    assert ShippingIn(**SHIPPING, phone=value).phone == value


# --- password reset ----------------------------------------------------------


async def test_reset_request_answers_the_same_for_unknown_addresses(client, mailbox):
    response = await client.post(
        "/api/v1/auth/password-reset/request", json={"email": "nobody@example.com"}
    )
    assert response.status_code == 202
    assert response.json() == {"status": "requested"}
    assert mailbox.sent == []


async def test_full_password_reset_flow(client, mailbox):
    user, _ = await create_user(client, email="reset@example.com")
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "test-password-safe-123"},
    )
    assert login.status_code == 200

    response = await client.post(
        "/api/v1/auth/password-reset/request", json={"email": " Reset@Example.com "}
    )
    assert response.status_code == 202
    assert response.json() == {"status": "requested"}
    assert len(mailbox.sent) == 1
    event, recipient, message = mailbox.sent[0]
    assert (event, recipient) == ("password_reset", "reset@example.com")
    assert message is not None
    assert message.action_url and message.action_url.startswith("http://test/reset-password?token=")
    assert message.action_url in message.text
    token = token_from(message)

    # Only a digest is stored.
    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        stored = await session.scalar(select(PasswordResetToken))
        assert stored is not None and stored.token_hash != token and len(stored.token_hash) == 64

    too_short = await client.post(
        "/api/v1/auth/password-reset/confirm", json={"token": token, "password": "short"}
    )
    assert too_short.status_code == 422

    confirmed = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": token, "password": "a-brand-new-password-42"},
    )
    assert confirmed.status_code == 204

    # Every existing session is signed out.
    async with sessions() as session:
        open_sessions = (
            await session.scalars(
                select(RefreshSession).where(
                    RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None)
                )
            )
        ).all()
        assert open_sessions == []

    old = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "test-password-safe-123"},
    )
    assert old.status_code == 401
    new = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "a-brand-new-password-42"},
    )
    assert new.status_code == 200

    # The link works once.
    again = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": token, "password": "another-new-password-43"},
    )
    assert again.status_code == 400
    assert again.json()["detail"]["code"] == "invalid_reset_token"


async def test_a_newer_link_replaces_the_older_one(client, mailbox):
    await create_user(client, email="twice@example.com")
    for _ in range(2):
        await client.post(
            "/api/v1/auth/password-reset/request", json={"email": "twice@example.com"}
        )
    first, second = (token_from(message) for _, _, message in mailbox.sent if message)
    stale = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": first, "password": "a-brand-new-password-42"},
    )
    assert stale.status_code == 400
    fresh = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": second, "password": "a-brand-new-password-42"},
    )
    assert fresh.status_code == 204


async def test_an_expired_link_is_refused(client, mailbox):
    await create_user(client, email="late@example.com")
    await client.post("/api/v1/auth/password-reset/request", json={"email": "late@example.com"})
    token = token_from(mailbox.sent[0][2])  # type: ignore[arg-type]
    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        stored = await session.scalar(select(PasswordResetToken))
        assert stored is not None
        stored.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        await session.commit()
    response = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": token, "password": "a-brand-new-password-42"},
    )
    assert response.status_code == 400


async def test_an_invented_token_is_refused(client):
    response = await client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": "x" * 43, "password": "a-brand-new-password-42"},
    )
    assert response.status_code == 400


# --- providers ---------------------------------------------------------------


def test_smtp_mode_needs_credentials():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, email_mode="smtp", smtp_username="shop@gmail.com")
    settings = Settings(
        _env_file=None,
        email_mode="smtp",
        smtp_username="shop@gmail.com",
        smtp_password=SecretStr("app-password-value"),
    )
    provider = build_email_provider(settings)
    assert isinstance(provider, SmtpEmailProvider)
    assert (provider.host, provider.port, provider.sender) == (
        "smtp.gmail.com",
        587,
        "shop@gmail.com",
    )


def test_console_mode_is_the_default():
    assert isinstance(build_email_provider(Settings(_env_file=None)), ConsoleEmailProvider)


async def test_smtp_provider_sends_with_starttls_and_login(monkeypatch):
    calls: list[str] = []
    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            calls.append(f"connect {host}:{port}")

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def starttls(self, context):
            calls.append("starttls")

        def login(self, username, password):
            calls.append(f"login {username}")

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    provider = SmtpEmailProvider(
        host="smtp.gmail.com",
        port=587,
        username="shop@gmail.com",
        password="app-password-value",
        sender="shop@gmail.com",
        sender_name="CREW",
        timeout=5,
    )
    await provider.send(
        "password_reset",
        "buyer@example.com",
        EmailMessage(subject="Reset your CREW password", text="Link: https://x/y", html="<p>x</p>"),
    )
    assert calls == ["connect smtp.gmail.com:587", "starttls", "login shop@gmail.com"]
    assert sent[0]["To"] == "buyer@example.com"
    assert sent[0]["Subject"] == "Reset your CREW password"
    assert "CREW" in sent[0]["From"]

    # Events with no written message are not mailed.
    await provider.send("order_confirmation", "buyer@example.com")
    assert len(sent) == 1


async def test_smtp_failures_surface_as_delivery_errors(monkeypatch):
    class Refusing:
        def __init__(self, *args, **kwargs):
            raise smtplib.SMTPAuthenticationError(535, b"bad credentials")

    monkeypatch.setattr(smtplib, "SMTP", Refusing)
    provider = SmtpEmailProvider(
        host="smtp.gmail.com",
        port=587,
        username="u",
        password="p",
        sender="u@gmail.com",
        sender_name="CREW",
        timeout=5,
    )
    with pytest.raises(EmailDeliveryError):
        await provider.send("password_reset", "a@b.co", EmailMessage(subject="s", text="t"))


@pytest.mark.parametrize(
    "field,value",
    [
        ("phone", "+44 20 7946 0958"),
        ("phone", "01301234567"),
        ("first_name", "B0b"),
        ("last_name", "123"),
        ("address_line1", "12 34"),
        ("region", "Narnia"),
        ("postal_code", "1234"),
    ],
)
def test_checkout_refuses_details_that_cannot_be_delivered(field, value):
    with pytest.raises(ValidationError):
        ShippingIn(**{**SHIPPING, field: value})


def test_checkout_tidies_and_names_the_governorate():
    shipping = ShippingIn(
        **{
            **SHIPPING,
            "first_name": "  Youssef ",
            "region": "kafr el sheikh",
            "phone": "010 0123 4567",
            "latitude": 30.05,
            "longitude": 31.24,
        }
    )
    assert shipping.first_name == "Youssef"
    assert shipping.region == "Kafr El Sheikh"
    assert (shipping.latitude, shipping.longitude) == (30.05, 31.24)


@pytest.mark.parametrize("pin", [{"latitude": 30.0}, {"latitude": 48.8, "longitude": 2.35}])
def test_a_map_pin_must_be_whole_and_in_egypt(pin):
    with pytest.raises(ValidationError):
        ShippingIn(**SHIPPING, **pin)


async def test_an_order_keeps_its_map_pin(client):
    pinned = {**SHIPPING, "phone": "01001234567", "latitude": 30.0444, "longitude": 31.2357}
    response = await checkout(client, "pin-test-000001", pinned)
    assert response.status_code == 201
    address = response.json()["shipping_address"]
    assert (address["latitude"], address["longitude"]) == (30.0444, 31.2357)
