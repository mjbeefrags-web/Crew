"""Server-side commercial metrics for the owner dashboard.

The frontend receives computed numbers and the formulas used, rather than
deriving business logic in the browser. Definitions follow standard ecommerce
practice (AOV, CLV, repeat rate, sell-through, turnover, gross margin).

COGS is not recorded in the schema yet, so gross margin and inventory turnover
use an explicit, configurable `cogs_ratio` assumption and are labelled as
proxies in the response. Replace it with real landed cost per variant when
stock arrives.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from statistics import median
from typing import Any

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Cart,
    ContactMessage,
    NewsletterSubscription,
    Order,
    OrderItem,
    Payment,
    ProductVariant,
    Wishlist,
)

FORMULAS = {
    "net_revenue_minor": "Sum of total_minor for paid, non-cancelled orders in the window.",
    "aov_minor": "net_revenue_minor / paid_orders",
    "units_per_order": "units_sold / paid_orders",
    "conversion_proxy": "paid_orders / (active_carts + paid_orders)",
    "repeat_rate": "customers with 2+ paid orders / customers with 1+ paid order",
    "purchase_frequency": "paid_orders / unique_customers",
    "clv_minor": "aov_minor x purchase_frequency x estimated_lifespan_periods",
    "sell_through": "units_sold / (units_sold + ending_stock_units)",
    "inventory_turnover": "(net_revenue_minor x cogs_ratio) / inventory_value_minor",
    "gross_margin_proxy": "(net_revenue_minor - cogs) / net_revenue_minor",
    "days_of_cover": "ending_stock_units / (units_sold / days)",
    "revenue_growth": "(current_net_revenue - previous_net_revenue) / previous_net_revenue",
    "moving_average_7d": "Trailing 7-day arithmetic mean of daily revenue.",
}


def _safe_div(numerator: float, denominator: float) -> float:
    return round(numerator / denominator, 6) if denominator else 0.0


def _breakdown(
    rows: list[dict[str, Any]], key: str, label_key: str | None = None
) -> list[dict[str, Any]]:
    totals: dict[str, dict[str, Any]] = {}
    for item in rows:
        field = item.get(key) or "UNMAPPED"
        row = totals.setdefault(
            field,
            {
                "key": field,
                "label": item.get(label_key or key, field),
                "revenue_minor": 0,
                "units": 0,
                "count": 0,
            },
        )
        row["revenue_minor"] += item["revenue_minor"]
        row["units"] += item["units"]
        row["count"] += item["count"]
    return sorted(
        totals.values(), key=lambda row: (-row["revenue_minor"], row["label"], row["key"])
    )


def _paid(since: datetime) -> list[Any]:
    """Orders that count as sales. A payment counts when a provider confirms it
    (`succeeded`) or, for cash on delivery, when the cash has been collected."""
    return [
        Order.created_at >= since,
        Order.status != "cancelled",
        Order.payments.any(Payment.status.in_(["succeeded", "collected", "paid"])),
    ]


async def compute_metrics(
    session: AsyncSession, *, days: int, cogs_ratio: float = 0.45
) -> dict[str, Any]:
    # The database adds things up. Loading every order into Python needed more
    # memory than the server has once there were some tens of thousands.
    now = datetime.now(UTC)
    start = now - timedelta(days=days)
    current = Order.created_at >= start
    day = func.date(Order.created_at)

    per_day = (
        await session.execute(
            select(
                day.label("day"),
                current.label("current"),
                func.count().label("orders"),
                func.sum(Order.total_minor).label("revenue"),
            )
            .where(*_paid(start - timedelta(days=days)))
            .group_by(day, current)
        )
    ).all()
    sold = [
        {
            "sku": row.sku,
            "name": row.name,
            "size": row.size,
            "color": row.color,
            "revenue_minor": int(row.revenue),
            "units": int(row.units),
            "count": int(row.count),
        }
        for row in await session.execute(
            select(
                OrderItem.sku,
                func.max(OrderItem.product_name).label("name"),
                OrderItem.size,
                OrderItem.color,
                func.sum(OrderItem.unit_price_minor * OrderItem.quantity).label("revenue"),
                func.sum(OrderItem.quantity).label("units"),
                func.count().label("count"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(*_paid(start))
            .group_by(OrderItem.sku, OrderItem.size, OrderItem.color)
        )
    ]
    units_per_day = {
        str(row.day): int(row.units)
        for row in await session.execute(
            select(day.label("day"), func.sum(OrderItem.quantity).label("units"))
            .join(Order, Order.id == OrderItem.order_id)
            .where(*_paid(start))
            .group_by(day)
        )
    }
    customers = (
        select(
            func.count().label("orders"),
            func.min(Order.created_at).label("first"),
            func.max(Order.created_at).label("last"),
        )
        .where(*_paid(start))
        .group_by(Order.user_id, case((Order.user_id.is_(None), func.lower(Order.email))))
        .subquery()
    )
    unique_customers = int(await session.scalar(select(func.count()).select_from(customers)) or 0)
    repeat = (
        await session.execute(
            select(customers.c.first, customers.c.last).where(customers.c.orders > 1)
        )
    ).all()

    revenue = sum(int(row.revenue) for row in per_day if row.current)
    previous_revenue = sum(int(row.revenue) for row in per_day if not row.current)
    paid_orders = sum(int(row.orders) for row in per_day if row.current)
    units = sum(item["units"] for item in sold)
    repeat_customers = len(repeat)
    gaps = [gap for row in repeat if (gap := (row.last - row.first).days) > 0]
    lifespan_days = max(1, int(median(gaps))) if gaps else days

    aov = _safe_div(revenue, paid_orders)
    purchase_frequency = _safe_div(paid_orders, unique_customers)
    lifespan_periods = max(1, round(lifespan_days / days))
    clv = round(aov * purchase_frequency * lifespan_periods)

    cart_count = int(
        await session.scalar(select(func.count(Cart.id)).where(Cart.created_at >= start)) or 0
    )
    wishlist_count = int(await session.scalar(select(func.count(Wishlist.id))) or 0)
    newsletter_count = int(
        await session.scalar(
            select(func.count(NewsletterSubscription.id)).where(
                NewsletterSubscription.created_at >= start
            )
        )
        or 0
    )
    contact_count = int(
        await session.scalar(
            select(func.count(ContactMessage.id)).where(ContactMessage.created_at >= start)
        )
        or 0
    )

    variants = (await session.scalars(select(ProductVariant))).all()
    stock_units = sum(variant.stock_quantity for variant in variants)
    inventory_value = sum(
        variant.stock_quantity * (variant.sale_price_minor or variant.price_minor)
        for variant in variants
    )
    cogs = round(revenue * cogs_ratio)
    gross_margin = _safe_div(revenue - cogs, revenue)
    turnover = _safe_div(cogs, inventory_value)
    daily_units = _safe_div(units, days)

    # Daily series with a trailing 7-day moving average.
    series: dict[str, dict[str, Any]] = {}
    for offset in range(days):
        key = (start + timedelta(days=offset)).date().isoformat()
        series[key] = {
            "date": key,
            "revenue_minor": 0,
            "orders": 0,
            "units": 0,
        }
    for row in per_day:
        point = series.get(str(row.day))
        if row.current and point is not None:
            point["revenue_minor"] += int(row.revenue)
            point["orders"] += int(row.orders)
            point["units"] = units_per_day.get(str(row.day), 0)
    trend = list(series.values())
    for index, point in enumerate(trend):
        window = trend[max(0, index - 6) : index + 1]
        point["moving_average_7d"] = round(
            sum(item["revenue_minor"] for item in window) / len(window)
        )

    # Monthly totals over the whole window (both periods), for the
    # month-over-month chart.
    months: dict[str, dict[str, Any]] = {}
    for row in per_day:
        key = str(row.day)[:7]
        month = months.setdefault(key, {"month": key, "revenue_minor": 0, "orders": 0})
        month["revenue_minor"] += int(row.revenue)
        month["orders"] += int(row.orders)

    low_stock = [
        {
            "sku": variant.sku,
            "size": variant.size,
            "color": variant.color,
            "stock": variant.stock_quantity,
        }
        for variant in variants
        if variant.stock_quantity <= 5
    ]

    return {
        "days": days,
        "generated_at": datetime.now(UTC).isoformat(),
        "source": "server",
        "assumptions": {
            "cogs_ratio": cogs_ratio,
            "cogs_is_proxy": True,
            "conversion_denominator": "active_carts + paid_orders (sessions not instrumented)",
            "lifespan_basis": "observed median gap between first and last repeat order",
        },
        "formulas": FORMULAS,
        "kpis": {
            "net_revenue_minor": revenue,
            "paid_orders": paid_orders,
            "units_sold": units,
            "aov_minor": aov,
            "units_per_order": _safe_div(units, paid_orders),
            "unique_customers": unique_customers,
            "repeat_customers": repeat_customers,
            "repeat_rate": _safe_div(repeat_customers, unique_customers),
            "purchase_frequency": purchase_frequency,
            "clv_minor": clv,
            "estimated_lifespan_days": lifespan_days,
            "conversion_proxy": _safe_div(paid_orders, cart_count + paid_orders),
            "active_carts": cart_count,
            "wishlist_count": wishlist_count,
            "newsletter_count": newsletter_count,
            "contact_count": contact_count,
            "ending_stock_units": stock_units,
            "inventory_value_minor": inventory_value,
            "cogs_minor_proxy": cogs,
            "gross_margin_proxy": gross_margin,
            "inventory_turnover_proxy": turnover,
            "sell_through": _safe_div(units, units + stock_units),
            "days_of_cover": _safe_div(stock_units, daily_units),
            "revenue_growth": _safe_div(revenue - previous_revenue, previous_revenue),
            "previous_revenue_minor": previous_revenue,
        },
        "trend": trend,
        "months": [months[key] for key in sorted(months)],
        "breakdowns": {
            "products": _breakdown(sold, "sku", "name"),
            "sizes": _breakdown(sold, "size"),
            "colors": _breakdown(sold, "color"),
        },
        "low_stock": low_stock,
    }
