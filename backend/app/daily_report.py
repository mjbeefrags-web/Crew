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
    lines += watch(week, month)
    return lines


def watch(week: dict, month: dict) -> list[str]:
    """Only what is unusual, with one suggestion each. Empty on a normal day."""
    notes: list[str] = []
    trend = week["trend"]
    if len(trend) >= 2:
        yesterday = trend[-2]["revenue_minor"]
        usual = sum(point["revenue_minor"] for point in trend[:-1]) / max(1, len(trend) - 1)
        if usual > 0 and yesterday < usual * 0.4:
            notes.append(
                f"Watch: yesterday's revenue was {yesterday / usual:.0%} of the 7-day "
                "average. Check checkout and the site were up, then post a story."
            )
        elif usual > 0 and yesterday > usual * 2:
            notes.append(
                "Watch: yesterday was more than double the usual. Check stock on the "
                "top pieces before the courier picks up."
            )
    sold_out = [row["sku"] for row in month.get("low_stock", []) if row["stock"] <= 0]
    if sold_out:
        notes.append("Watch: sold out: " + ", ".join(sold_out[:5]) + ". Restock or hide them.")
    cover = month["kpis"].get("days_of_cover", 0)
    if 0 < cover < 14:
        notes.append(
            f"Watch: at the last 30 days' pace, all stock lasts about {cover:.0f} days. "
            "Time to plan the next production run."
        )
    return notes[:5]


async def main() -> None:
    try:
        lines = await report()
        await discord.send(get_settings(), "CREW daily", lines)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
