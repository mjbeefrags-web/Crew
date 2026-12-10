"""Discord channel notes: new orders, courier changes, outages, daily totals.

One incoming webhook URL (Discord: channel settings, Integrations, Webhooks)
in ``DISCORD_WEBHOOK_URL``. Without it every call is a no-op. A note never
raises and never holds up the request that caused it.
"""

import asyncio
import logging
from typing import Any

import httpx

from app.core.config import Settings

logger = logging.getLogger("crewww.discord")
# Strong references, so a fire-and-forget task is not collected mid-send.
_pending: set[asyncio.Task[None]] = set()


async def send(settings: Settings, title: str, lines: list[str], colour: int = 0xFEC652) -> None:
    url = settings.discord_webhook_url.get_secret_value() if settings.discord_webhook_url else ""
    if not url:
        return
    body: dict[str, Any] = {
        "username": "CREW",
        "embeds": [{"title": title[:250], "description": "\n".join(lines)[:3900], "color": colour}],
        # Never ping @everyone from order data a customer typed.
        "allowed_mentions": {"parse": []},
    }
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.post(url, json=body)
            response.raise_for_status()
    except Exception as exc:  # a missed note must not break anything
        logger.warning("discord_note_failed", extra={"error": type(exc).__name__})


def notify(settings: Settings, title: str, lines: list[str], colour: int = 0xFEC652) -> None:
    """Send in the background; returns at once."""
    try:
        task = asyncio.get_running_loop().create_task(send(settings, title, lines, colour))
    except RuntimeError:
        return
    _pending.add(task)
    task.add_done_callback(_pending.discard)
