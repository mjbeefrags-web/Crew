"""Discord: two bots, two channels.

* **CREW Business** (``DISCORD_BUSINESS_WEBHOOK_URL``): new orders, courier
  updates, the daily numbers and the watcher's notes.
* **CREW DevOps** (``DISCORD_DEVOPS_WEBHOOK_URL``): anything wrong with the
  running system: server errors, a failed courier hand-over, outages and
  failed deploys (the last two come from GitHub Actions).

``DISCORD_WEBHOOK_URL`` is the fallback for both, so one channel still works.
Each URL may be a plain Discord channel webhook, or the ingest URL of the
separate monitoring bot server, which accepts the same message format.
Without any URL every call is a no-op. A note never raises and never holds
up the request that caused it, and never pings @everyone.
"""

import asyncio
import logging
import time
from typing import Any, Literal

import httpx

from app.core.config import Settings

logger = logging.getLogger("crewww.discord")
Channel = Literal["business", "devops"]
NAMES = {"business": "CREW Business", "devops": "CREW DevOps"}
GOLD, RED, AMBER, GREEN = 0xFEC652, 0xE5484D, 0xF5A524, 0x30A46C
# Strong references, so a fire-and-forget task is not collected mid-send.
_pending: set[asyncio.Task[None]] = set()
# The same alert at most once per quiet period (a crash loop is one message).
_last_sent: dict[str, float] = {}
QUIET_SECONDS = 600


def _url(settings: Settings, channel: Channel) -> str:
    specific = (
        settings.discord_business_webhook_url
        if channel == "business"
        else settings.discord_devops_webhook_url
    )
    for secret in (specific, settings.discord_webhook_url):
        if secret and secret.get_secret_value():
            return secret.get_secret_value()
    return ""


async def send(
    settings: Settings,
    title: str,
    lines: list[str],
    colour: int = GOLD,
    channel: Channel = "business",
) -> None:
    url = _url(settings, channel)
    if not url:
        return
    body: dict[str, Any] = {
        "username": NAMES[channel],
        "embeds": [{"title": title[:250], "description": "\n".join(lines)[:3900], "color": colour}],
        "allowed_mentions": {"parse": []},
    }
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.post(url, json=body)
            response.raise_for_status()
    except Exception as exc:  # a missed note must not break anything
        logger.warning("discord_note_failed", extra={"error": type(exc).__name__})


def notify(
    settings: Settings,
    title: str,
    lines: list[str],
    colour: int = GOLD,
    channel: Channel = "business",
    once_per: str | None = None,
) -> None:
    """Send in the background; returns at once.

    ``once_per`` names the alert: the same name is sent at most once every
    ten minutes, so a repeating failure doesn't flood the channel.
    """
    if once_per:
        now = time.monotonic()
        if now - _last_sent.get(once_per, -QUIET_SECONDS) < QUIET_SECONDS:
            return
        _last_sent[once_per] = now
    try:
        task = asyncio.get_running_loop().create_task(send(settings, title, lines, colour, channel))
    except RuntimeError:
        return
    _pending.add(task)
    task.add_done_callback(_pending.discard)
