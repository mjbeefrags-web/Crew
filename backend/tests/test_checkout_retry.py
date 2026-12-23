"""One checkout is one order, at the price the customer agreed to."""

from __future__ import annotations

import asyncio
from uuid import uuid4

from sqlalchemy import func, select, update

from app.models import Cart, Order, ProductVariant
from tests.test_api import create_product, create_user
from tests.test_order_fulfilment import SHIPPING, _stock


def body(product_id, quantity: int = 1, **extra) -> dict:
    line = {"product_id": str(product_id), "size": "M", "color": "Black", "quantity": quantity}
    return {"lines": [line], "shipping": SHIPPING, **extra}


async def place(client, payload: dict, key: str, headers: dict | None = None):
    return await client.post(
        "/api/v1/checkout", json=payload, headers={"Idempotency-Key": key, **(headers or {})}
    )


async def count(client, model) -> int:
    async with client._transport.app.state.test_sessions() as session:
        return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def set_price(client, price: int) -> None:
    async with client._transport.app.state.test_sessions() as session:
        await session.execute(update(ProductVariant).values(price_minor=price))
        await session.commit()


async def test_a_lost_answer_and_a_retry_make_one_order(client):
    product_id, variant_id = await create_product(client)
    key = str(uuid4())
    first = await place(client, body(product_id), key)
    # The answer never reached the browser, so neither did its cookie.
    client.cookies.clear()
    second = await place(client, body(product_id), key)
    assert second.json()["id"] == first.json()["id"]
    assert (first.json()["already_placed"], second.json()["already_placed"]) == (False, True)
    assert await count(client, Order) == 1
    assert await _stock(client, variant_id) == 2
    # The retry's cookie opens the order page.
    assert (await client.get(f"/api/v1/orders/{first.json()['id']}")).status_code == 200


async def test_the_page_can_ask_whether_an_attempt_went_through(client):
    product_id, _ = await create_product(client)
    key = str(uuid4())
    headers = {"Idempotency-Key": key}
    assert (await client.get("/api/v1/checkout/attempt", headers=headers)).status_code == 404
    order = (await place(client, body(product_id), key)).json()
    client.cookies.clear()
    found = await client.get("/api/v1/checkout/attempt", headers=headers)
    assert found.status_code == 200
    assert found.json()["id"] == order["id"]


async def test_a_guessable_key_does_not_open_someone_elses_order(client):
    product_id, _ = await create_product(client)
    await place(client, body(product_id), "short-key-0001")
    client.cookies.clear()
    stolen = await place(client, body(product_id), "short-key-0001")
    assert stolen.status_code == 409
    assert stolen.json()["detail"]["code"] == "idempotency_conflict"


async def test_a_key_from_another_browser_is_refused(client):
    product_id, _ = await create_product(client)
    key = str(uuid4())
    await place(client, body(product_id), key)
    client.cookies.clear()
    client.cookies.set("crewww_cart", "x" * 43, path="/api/v1")
    assert (await place(client, body(product_id), key)).status_code == 409


async def test_a_double_tap_on_the_last_piece_is_one_order(client):
    product_id, variant_id = await create_product(client, stock=1)
    key = str(uuid4())
    await place(client, body(product_id), key)
    again = await asyncio.gather(*(place(client, body(product_id), key) for _ in range(3)))
    assert {r.status_code for r in again} == {201}
    assert len({r.json()["id"] for r in again}) == 1
    assert await _stock(client, variant_id) == 0


async def test_a_changed_price_needs_the_customers_yes(client):
    product_id, variant_id = await create_product(client)
    await set_price(client, 9999)
    key = str(uuid4())
    refused = await place(client, body(product_id, expected_total_minor=7999 + 700), key)
    assert refused.status_code == 409
    detail = refused.json()["detail"]
    assert detail["code"] == "price_changed"
    assert (detail["total_minor"], detail["currency"]) == (9999 + 700, "EGP")
    assert await count(client, Order) == 0
    assert await _stock(client, variant_id) == 3
    # They agree: same attempt, new figure.
    placed = await place(client, body(product_id, expected_total_minor=10699), key)
    assert placed.status_code == 201
    assert placed.json()["total_minor"] == 10699


async def test_a_client_that_sends_no_total_still_works(client):
    product_id, _ = await create_product(client)
    assert (await place(client, body(product_id), str(uuid4()))).status_code == 201


async def test_a_guest_without_a_cookie_can_open_their_order(client):
    product_id, _ = await create_product(client)
    order = (await place(client, body(product_id), str(uuid4()))).json()
    assert (await client.get(f"/api/v1/orders/{order['id']}")).status_code == 200


async def test_an_expired_sign_in_is_not_a_guest_order(client):
    product_id, _ = await create_product(client)
    expired = {"Authorization": "Bearer not.a.live.token"}
    answer = await place(client, body(product_id), str(uuid4()), expired)
    assert answer.status_code == 401
    assert await count(client, Order) == 0


async def test_looking_at_the_shop_stores_no_cart(client):
    for _ in range(3):
        empty = await client.get("/api/v1/cart")
        assert empty.status_code == 200
        assert empty.json() == {"id": None, "items": [], "subtotal_minor": 0, "currency": "EGP"}
    assert (await client.delete("/api/v1/cart")).status_code == 200
    assert (await client.delete(f"/api/v1/cart/items/{uuid4()}")).json()["items"] == []
    _, token = await create_user(client)
    signed_in = {"Authorization": f"Bearer {token}"}
    assert (await client.get("/api/v1/cart", headers=signed_in)).json()["id"] is None
    assert await count(client, Cart) == 0


async def test_adding_after_the_old_cart_was_cleaned_up_keeps_past_orders(client):
    product_id, _ = await create_product(client)
    order = (await place(client, body(product_id), str(uuid4()))).json()
    line = {"product_id": str(product_id), "size": "M", "color": "Black", "quantity": 1}
    assert (await client.post("/api/v1/cart/items", json=line)).status_code == 200
    assert await count(client, Cart) == 1
    assert (await client.get(f"/api/v1/orders/{order['id']}")).status_code == 200
