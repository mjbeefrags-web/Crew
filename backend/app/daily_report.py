"""Post yesterday-and-this-month numbers to Discord.

    python -m app.daily_report

Reads the database directly (DATABASE_URL) and posts to DISCORD_WEBHOOK_URL.
Scheduled once a day by .github/workflows/uptime.yml; safe to run by hand.
"""

from __future__ import annotations

import asyncio

from app.analytics.metrics import compute_metrics
from app.core.config import get_settings
from app.db.session import SessionFactory, engine
from app.integrations import discord


def _egp(minor: float) -> str:
    return f"{minor / 100:,.0f} EGP"


async def report() -> list[str]:
    async with SessionFactory() as session:
        week = await compute_metrics(session, days=7)
        month = await compute_metrics(session, days=30)
    yesterday = week["trend"][-2] if len(week["trend"]) > 1 else {}
    k7, k30 = week["kpis"], month["kpis"]
    lines = [
        f"Yesterday: {yesterday.get('orders', 0)} orders, "
        f"{_egp(yesterday.get('revenue_minor', 0))}",
        f"Last 7 days: {k7['paid_orders']} orders, {_egp(k7['net_revenue_minor'])}, "
        f"average order {_egp(k7['aov_minor'])}",
        f"Last 30 days: {k30['paid_orders']} orders, {_egp(k30['net_revenue_minor'])}, "
        f"repeat customers {k30['repeat_rate']:.0%}",
    ]
    low = [row["sku"] for row in month.get("low_stock", [])[:5]]
    if low:
        lines.append("Running low: " + ", ".join(low))
    return lines


async def main() -> None:
    try:
        lines = await report()
        await discord.send(get_settings(), "CREW daily", lines)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
