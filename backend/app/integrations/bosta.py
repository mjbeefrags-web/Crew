"""Bosta courier: hand each new order over, then follow it.

Off until ``BOSTA_API_KEY`` is set. Two halves:

* ``hand_over`` creates a cash-on-delivery delivery for a new order and
  stores the tracking number on it. It runs after checkout has answered the
  customer, so Bosta being slow or down never blocks or fails an order; a
  failed hand-over is posted to Discord to be done by hand.
* ``apply_state`` is used by the webhook (api/webhooks.py). The order only
  ever moves forward, along steps the admin console also allows: out for
  delivery -> ``shipped``, delivered -> ``delivered``. Anything else
  (returns, failed attempts, cancellations) is stored as the courier state
  and posted to Discord for a person to decide; stock and payments are never
  touched from here.

VERIFY BEFORE GOING LIVE: the request fields and state codes below follow
Bosta's public v2 API docs as understood when this was written. Check them
against the docs in your Bosta account and adjust ``_delivery_body`` and
``SHIPPED_STATES`` / ``DELIVERED_STATES`` if they differ.
"""

import asyncio
import logging
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import select

from app.core import egypt
from app.core.config import Settings
from app.integrations import discord
from app.models import Order

logger = logging.getLogger("crewww.bosta")
_pending: set[asyncio.Task[None]] = set()

# Bosta state codes (see the note above).
SHIPPED_STATES = {"41", "out for delivery"}
DELIVERED_STATES = {"45", "delivered"}
FORWARD = {
    "shipped": {"confirmed", "processing"},
    "delivered": {"shipped"},
}


def enabled(settings: Settings) -> bool:
    return bool(settings.bosta_api_key and settings.bosta_api_key.get_secret_value())


def _delivery_body(order: Order) -> dict[str, Any]:
    address = order.shipping_address or {}
    pieces = sum(item.quantity for item in order.items)
    body: dict[str, Any] = {
        "type": 10,  # send a package
        "specs": {"packageDetails": {"itemsCount": pieces, "description": "CREW clothing"}},
        "cod": order.total_minor / 100,  # cash on delivery, in pounds
        "businessReference": str(order.id),
        "dropOffAddress": {
            "city": address.get("city") or "",
            "firstLine": address.get("address_line1") or "",
            "secondLine": address.get("address_line2") or "",
            "zone": address.get("region") or "",
        },
        "receiver": {
            "firstName": order.first_name,
            "lastName": order.last_name,
            "phone": order.phone,
            "email": order.email,
        },
    }
    # The customer's map pin, as a link the courier can open.
    # VERIFY BEFORE GOING LIVE: the field name for courier notes.
    if address.get("latitude") is not None and address.get("longitude") is not None:
        body["notes"] = "Location pin: " + egypt.map_link(
            float(address["latitude"]), float(address["longitude"])
        )
    return body


async def create_delivery(settings: Settings, order: Order) -> str:
    """Create the delivery and return Bosta's tracking number."""
    key = settings.bosta_api_key.get_secret_value() if settings.bosta_api_key else ""
    async with httpx.AsyncClient(base_url=settings.bosta_api_url, timeout=15) as client:
        response = await client.post(
            "/deliveries",
            json=_delivery_body(order),
            headers={"Authorization": key},
        )
        response.raise_for_status()
        data = response.json()
    payload = data.get("data", data) if isinstance(data, dict) else {}
    tracking = str(payload.get("trackingNumber") or "")
    if not tracking:
        raise ValueError("Bosta answered without a tracking number")
    return tracking


async def _hand_over(settings: Settings, order_id: UUID) -> None:
    from app.db.session import SessionFactory

    async with SessionFactory() as session:
        order = await session.scalar(select(Order).where(Order.id == order_id))
        if order is None or order.courier_tracking:
            return
        try:
            order.courier_tracking = await create_delivery(settings, order)
            order.courier_state = "created"
            await session.commit()
        except Exception as exc:
            logger.warning("bosta_hand_over_failed", extra={"error": type(exc).__name__})
            await discord.send(
                settings,
                "Courier hand-over failed",
                [
                    f"Order `{order_id}` was not sent to Bosta ({type(exc).__name__}).",
                    "Create the delivery in Bosta by hand.",
                ],
                discord.RED,
                channel="devops",
            )


def hand_over(settings: Settings, order_id: UUID) -> None:
    """Start the hand-over in the background; returns at once."""
    if not enabled(settings):
        return
    try:
        task = asyncio.get_running_loop().create_task(_hand_over(settings, order_id))
    except RuntimeError:
        return
    _pending.add(task)
    task.add_done_callback(_pending.discard)


def next_status(order_status: str, courier_state: str) -> str | None:
    """The forward step a courier state allows, if any."""
    state = courier_state.strip().lower()
    target = (
        "shipped" if state in SHIPPED_STATES else "delivered" if state in DELIVERED_STATES else None
    )
    if target and order_status in FORWARD[target]:
        return target
    return None
