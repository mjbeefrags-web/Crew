"""Order emails: one per step the customer can see.

The steps, as the customer sees them (stored status in brackets):

* received, waiting for confirmation (``confirmed``, written by checkout)
* confirmed, being prepared (``processing``)
* out for delivery (``shipped``)
* delivered (``delivered``)
* cancelled (``cancelled``)

Copy carries only facts from the order itself (number, pieces, total,
address, phone) and facts the storefront already states (cash on delivery;
the courier calls before delivery). No delivery dates, policies or contact
details are promised here.
"""

import logging
from collections.abc import Iterable
from html import escape
from typing import Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from app.core import egypt
from app.core.config import Settings
from app.core.security import link_key
from app.integrations import outbox
from app.integrations.email import EmailMessage
from app.models import EmailOutbox, Order

logger = logging.getLogger("crewww.email")


class _Item(Protocol):
    product_name: str
    size: str
    color: str
    quantity: int
    unit_price_minor: int


class _Order(Protocol):
    id: object
    first_name: str
    phone: str
    currency: str
    total_minor: int
    shipping_address: dict[str, str]

    @property
    def items(self) -> Iterable[_Item]: ...


# Stored status -> email event.
EVENT_FOR_STATUS = {
    "confirmed": "order_received",
    "processing": "order_confirmed",
    "shipped": "order_out_for_delivery",
    "delivered": "order_delivered",
    "cancelled": "order_cancelled",
}


def reference(order: _Order) -> str:
    """The short order number customers see (first 8 characters, capitals)."""
    return str(order.id).replace("-", "")[:8].upper()


def money(minor: int, currency: str) -> str:
    whole, cents = divmod(minor, 100)
    amount = f"{whole:,}" if cents == 0 else f"{whole:,}.{cents:02d}"
    return f"{currency} {amount}"


def _address(order: _Order) -> list[str]:
    a = order.shipping_address or {}
    lines = [a.get("address_line1", ""), a.get("address_line2", "")]
    city, region = a.get("city") or "", a.get("region") or ""
    place = ", ".join(part for part in (city, "" if region == city else region) if part)
    return [line for line in (*lines, place) if line]


def _pieces(order: _Order) -> list[str]:
    return [
        f"{item.quantity} x {item.product_name} ({item.color}, {item.size}), "
        f"{money(item.unit_price_minor * item.quantity, order.currency)}"
        for item in order.items
    ]


def order_url(order: _Order, settings: Settings) -> str:
    """The order page, with the code that opens it on any device.

    The code sits after the ``#``: browsers keep that part to themselves, so it
    never reaches a server log, an analytics event or a Referer header.
    """
    key = link_key(settings, "order", str(order.id))
    return f"{settings.post_login_origin}/order/{order.id}#key={key}"


def order_message(event: str, order: _Order, url: str) -> EmailMessage:
    ref = reference(order)
    total = money(order.total_minor, order.currency)
    name = order.first_name or "there"
    subject, lead, after = {
        "order_received": (
            f"We've got your order {ref}",
            "Thanks for your order. It's waiting for us to confirm it.",
            "We'll email you again when it's confirmed.",
        ),
        "order_confirmed": (
            f"Your order {ref} is confirmed",
            "Your order is confirmed. We're preparing it now.",
            "We'll email you when it's out for delivery.",
        ),
        "order_out_for_delivery": (
            f"Your order {ref} is out for delivery",
            "Your order is out for delivery.",
            f"The courier calls {order.phone or 'your phone'} before delivery. "
            f"Have {total} ready in cash.",
        ),
        "order_delivered": (
            f"Your order {ref} was delivered",
            "Your order was delivered.",
            "Thank you for wearing CREW.",
        ),
        "order_cancelled": (
            f"Your order {ref} was cancelled",
            "Your order was cancelled.",
            "Nothing was collected for it.",
        ),
    }[event]
    pieces = _pieces(order)
    address = _address(order)
    text = "\n".join(
        [
            f"Hi {name},",
            "",
            lead,
            "",
            f"Order {ref}",
            *pieces,
            f"Total: {total}, paid in cash on delivery",
            "",
            "Delivering to:",
            *address,
            "",
            after,
            "",
            f"See your order: {url}",
            "",
        ]
    )
    e = escape
    html = (
        f"<p>Hi {e(name)},</p><p>{e(lead)}</p>"
        f"<p><strong>Order {e(ref)}</strong><br>"
        + "<br>".join(e(line) for line in pieces)
        + f"<br>Total: {e(total)}, paid in cash on delivery</p>"
        + "<p>Delivering to:<br>"
        + "<br>".join(e(line) for line in address)
        + f"</p><p>{e(after)}</p>"
        + f'<p><a href="{e(url, quote=True)}">See your order</a></p>'
    )
    return EmailMessage(subject=subject, text=text, html=html, action_url=url)


def owner_message(order: Order, site: str) -> EmailMessage:
    """What the owner needs to confirm and pack a new order."""
    ref = reference(order)
    address = order.shipping_address or {}
    lines = [
        f"New order {ref}",
        *_pieces(order),
        f"Total: {money(order.total_minor, order.currency)}, cash on delivery",
        "",
        f"{order.first_name} {order.last_name}",
        order.phone,
        order.email,
        *_address(order),
    ]
    if address.get("latitude") is not None and address.get("longitude") is not None:
        lines.append(
            "Pin: " + egypt.map_link(float(address["latitude"]), float(address["longitude"]))
        )
    lines += ["", f"Confirm it in the console: {site}/admin", ""]
    return EmailMessage(subject=f"New order {ref}", text="\n".join(lines))


def queue_order_emails(
    session: AsyncSession, order: Order, settings: Settings, *, placed: bool = False
) -> list[EmailOutbox]:
    """Put the email for the order's current step in the caller's transaction.

    ``placed`` adds the owner's copy for a new order. A mistake in the wording
    must never cost an order, so nothing here raises.
    """
    event = EVENT_FOR_STATUS.get(order.status)
    if event is None:
        return []
    try:
        customer = order_message(event, order, order_url(order, settings))
        owner = owner_message(order, settings.post_login_origin)
    except Exception:
        logger.exception("order_email_not_written event=%s", event)
        return []
    rows = [outbox.queue(session, event, order.email, customer)]
    if placed and settings.owner_email:
        rows.append(outbox.queue(session, "owner_new_order", settings.owner_email, owner))
    return rows
