"""Who can open an order: its customer, wherever they are, and nobody else."""

from __future__ import annotations

from uuid import uuid4

import pytest
from sqlalchemy import update

from app.integrations.email import get_email_provider
from app.models import User
from tests.test_api import create_product, create_user
from tests.test_checkout_retry import body, place
from tests.test_order_fulfilment import SHIPPING, _admin_headers
from tests.test_phone_and_reset import CapturingEmail

PHONE = "+201001234567"


async def guest_order(client) -> dict:
    product_id, _ = await create_product(client)
    payload = body(product_id)
    payload["shipping"] = {**SHIPPING, "phone": PHONE}
    return (await place(client, payload, str(uuid4()))).json()


async def account(client, *, confirmed: bool, email: str = SHIPPING["email"]) -> dict[str, str]:
    user, token = await create_user(client, email=email)
    async with client._transport.app.state.test_sessions() as session:
        await session.execute(
            update(User).where(User.id == user.id).values(email_verified=confirmed)
        )
        await session.commit()
    return {"Authorization": f"Bearer {token}"}


async def test_the_emailed_link_opens_the_order_on_any_device(client):
    box = CapturingEmail()
    client._transport.app.dependency_overrides[get_email_provider] = lambda: box
    order = await guest_order(client)
    admin = await _admin_headers(client)
    await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status", json={"status": "processing"}, headers=admin
    )
    keys = {message.action_url.split("#key=")[1] for _, _, message in box.sent}
    assert len(keys) == 1
    client.cookies.clear()
    url = f"/api/v1/orders/{order['id']}"
    assert (await client.get(url)).status_code == 404
    opened = await client.get(url, headers={"X-Order-Key": keys.pop()})
    assert opened.status_code == 200
    assert opened.json()["status"] == "processing"
    assert (await client.get(url, headers={"X-Order-Key": "x" * 32})).status_code == 404


async def test_one_orders_code_does_not_open_another(client):
    order = await guest_order(client)
    found = await client.post(
        "/api/v1/orders/find", json={"reference": order["id"][:8], "phone": PHONE}
    )
    client.cookies.clear()
    other = await client.get(
        f"/api/v1/orders/{uuid4()}", headers={"X-Order-Key": found.json()["key"]}
    )
    assert other.status_code == 404


@pytest.mark.parametrize(
    ("reference", "phone"),
    [
        (lambda i: i[:8].upper(), "0100 123 4567"),
        (lambda i: f"#{i[:8]}", "+20 100 123 4567"),
        (lambda i: i, "01001234567"),
    ],
)
async def test_find_my_order(client, reference, phone):
    order = await guest_order(client)
    client.cookies.clear()
    found = await client.post(
        "/api/v1/orders/find", json={"reference": reference(order["id"]), "phone": phone}
    )
    assert found.status_code == 200, found.text
    assert found.json()["id"] == order["id"]
    opened = await client.get(
        f"/api/v1/orders/{order['id']}", headers={"X-Order-Key": found.json()["key"]}
    )
    assert opened.status_code == 200


async def test_every_miss_gets_the_same_answer(client):
    order = await guest_order(client)
    tries = [
        {"reference": order["id"][:8], "phone": "01109999999"},
        {"reference": "00000000", "phone": PHONE},
        {"reference": "nonsense", "phone": PHONE},
        {"reference": order["id"][:8], "phone": "not a phone"},
    ]
    answers = [await client.post("/api/v1/orders/find", json=t) for t in tries]
    assert {a.status_code for a in answers} == {404}
    assert len({a.text for a in answers}) == 1


async def test_a_guest_who_signs_in_afterwards_still_sees_the_order(client):
    order = await guest_order(client)
    headers = await account(client, confirmed=False)
    assert (await client.get(f"/api/v1/orders/{order['id']}", headers=headers)).status_code == 200
    listed = (await client.get("/api/v1/orders", headers=headers)).json()
    assert [row["id"] for row in listed] == [order["id"]]


async def test_a_confirmed_address_brings_guest_orders_into_the_account(client):
    order = await guest_order(client)
    headers = await account(client, confirmed=True)
    client.cookies.clear()
    listed = (await client.get("/api/v1/orders", headers=headers)).json()
    assert [row["id"] for row in listed] == [order["id"]]
    assert (await client.get(f"/api/v1/orders/{order['id']}", headers=headers)).status_code == 200


async def test_registering_with_someones_address_shows_nothing(client):
    order = await guest_order(client)
    headers = await account(client, confirmed=False)
    client.cookies.clear()
    assert (await client.get("/api/v1/orders", headers=headers)).json() == []
    assert (await client.get(f"/api/v1/orders/{order['id']}", headers=headers)).status_code == 404


async def test_a_confirmed_stranger_sees_nothing(client):
    order = await guest_order(client)
    headers = await account(client, confirmed=True, email="stranger@example.com")
    client.cookies.clear()
    assert (await client.get("/api/v1/orders", headers=headers)).json() == []
    assert (await client.get(f"/api/v1/orders/{order['id']}", headers=headers)).status_code == 404
