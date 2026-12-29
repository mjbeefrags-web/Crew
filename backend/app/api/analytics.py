"""First-party analytics: public event ingestion and owner-only reporting."""

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from redis.asyncio import Redis
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_redis, require_permission
from app.core.config import get_settings
from app.core.ratelimit import client_ip, over_limit
from app.core.rbac import Permission
from app.db.session import get_session
from app.models import AnalyticsEvent, Order, OrderItem, Product, ProductVariant

ALLOWED_TYPES = {
    "page_view",
    "product_view",
    "add_to_bag",
    "drop_view",
    "drop_colorway",
    "drop_add",
    "world_destination",
    "search",
    "fit_check",
    "sound_opt_in",
    "heartbeat",
}

# One browser session can legitimately produce a page view, a few product
# views and a heartbeat each minute. Anything far above that is a script, and
# writing every one of those rows is what turns this table into a bottleneck.
MAX_EVENTS_PER_SESSION_MINUTE = 120
# A whole household or office shares one address; still far above real use.
MAX_EVENTS_PER_ADDRESS_MINUTE = 600
# The site collects events and sends them together; this is far above its size.
MAX_EVENTS_PER_BATCH = 50

public = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


async def write_waiting_events(request: Request) -> None:
    """The owner's pages show everything up to now, not up to the last write."""
    batcher = getattr(request.app.state, "analytics", None)
    if batcher is not None:
        await batcher.write_all()


admin = APIRouter(
    prefix="/api/v1/admin/analytics",
    tags=["analytics"],
    dependencies=[
        Depends(require_permission(Permission.ANALYTICS_VIEW)),
        Depends(write_waiting_events),
    ],
)


class EventDetails(BaseModel):
    type: str = Field(max_length=48)
    product_id: str | None = Field(default=None, max_length=64)
    product_slug: str | None = Field(default=None, max_length=200)
    sku: str | None = Field(default=None, max_length=100)
    drop_slug: str | None = Field(default=None, max_length=120)
    destination: str | None = Field(default=None, max_length=120)
    query: str | None = Field(default=None, max_length=200)


class AnalyticsEventIn(EventDetails):
    session_id: str = Field(min_length=6, max_length=64)


class AnalyticsBatchIn(BaseModel):
    session_id: str = Field(min_length=6, max_length=64)
    events: list[EventDetails] = Field(min_length=1, max_length=MAX_EVENTS_PER_BATCH)


@public.post("/events", status_code=202)
async def ingest_event(
    payload: AnalyticsEventIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    redis: Redis | None = Depends(get_redis),
) -> dict[str, bool]:
    """Store a first-party event. Bounded fields only; no personal data."""
    return await _store(payload.session_id, [payload], request, session, redis)


@public.post("/events/batch", status_code=202)
async def ingest_events(
    payload: AnalyticsBatchIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    redis: Redis | None = Depends(get_redis),
) -> dict[str, bool]:
    """Several events of one visit in one request."""
    return await _store(payload.session_id, payload.events, request, session, redis)


async def _store(
    session_id: str,
    details: Sequence[EventDetails],
    request: Request,
    session: AsyncSession,
    redis: Redis | None,
) -> dict[str, bool]:
    if any(item.type not in ALLOWED_TYPES for item in details):
        raise HTTPException(status_code=400, detail="Unknown analytics event type.")
    if redis is not None:
        try:
            # Per session, and per address: the session id comes from the
            # client, so a fresh one per request must not mean no limit.
            per_session = await over_limit(
                redis,
                f"analytics:rate:{session_id}",
                MAX_EVENTS_PER_SESSION_MINUTE,
                60,
                hits=len(details),
            )
            per_address = await over_limit(
                redis,
                f"analytics:ip:{client_ip(request, get_settings())}",
                MAX_EVENTS_PER_ADDRESS_MINUTE,
                60,
                hits=len(details),
            )
            if per_session or per_address:
                # Accepted but not stored: the browser sends fire-and-forget
                # beacons, so an error here would only create retry noise.
                return {"accepted": True}
        except Exception:
            # Analytics is best effort; an unavailable Redis must not drop the
            # event that the visitor actually generated.
            pass
    # Stamp the receipt time so waiting in the queue cannot distort the
    # dashboard's time series.
    now = datetime.now(UTC)
    events = [
        {"session_id": session_id, **item.model_dump(), "created_at": now} for item in details
    ]
    batcher = getattr(request.app.state, "analytics", None)
    if batcher is not None and batcher.enabled and await batcher.enqueue_many(events):
        return {"accepted": True}
    # No queue available (Redis down, or a full queue): fall back to the same
    # synchronous write this endpoint always did. An analytics outage must
    # never cost the visitor a page.
    session.add_all(AnalyticsEvent(**event) for event in events)
    # The request's session is rolled back on close, so an uncommitted insert
    # here was silently discarded and the owner dashboard stayed empty.
    await session.commit()
    return {"accepted": True}


def _window(days: int) -> datetime:
    return datetime.now(UTC) - timedelta(days=days)


@admin.get("/events")
async def recent_events(
    session: AsyncSession = Depends(get_session),
    days: int = Query(default=7, ge=1, le=90),
    limit: int = Query(default=500, ge=1, le=2000),
) -> dict[str, object]:
    """Recent first-party events for the behaviour panels."""
    rows = (
        (
            await session.execute(
                select(AnalyticsEvent)
                .where(AnalyticsEvent.created_at >= _window(days))
                .order_by(AnalyticsEvent.created_at.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return {
        "days": days,
        "events": [
            {
                "id": str(row.id),
                "type": row.type,
                "createdAt": row.created_at.isoformat(),
                "productId": row.product_id,
                "productSlug": row.product_slug,
                "sku": row.sku,
                "dropSlug": row.drop_slug,
                "destination": row.destination,
                "query": row.query,
            }
            for row in rows
        ],
    }


@admin.get("/live")
async def live_metrics(
    session: AsyncSession = Depends(get_session),
) -> dict[str, object]:
    """Approximate live audience from recent first-party heartbeats and events."""
    now = datetime.now(UTC)
    five_minutes = now - timedelta(minutes=5)
    one_hour = now - timedelta(hours=1)

    active = await session.scalar(
        select(func.count(distinct(AnalyticsEvent.session_id))).where(
            AnalyticsEvent.created_at >= five_minutes
        )
    )
    recent = await session.scalar(
        select(func.count()).where(AnalyticsEvent.created_at >= five_minutes)
    )
    hourly = await session.scalar(select(func.count()).where(AnalyticsEvent.created_at >= one_hour))
    top_rows = (
        await session.execute(
            select(
                AnalyticsEvent.product_slug.label("slug"),
                func.count().label("views"),
            )
            .where(
                AnalyticsEvent.created_at >= one_hour,
                AnalyticsEvent.type == "product_view",
                AnalyticsEvent.product_slug.is_not(None),
            )
            .group_by("slug")
            .order_by(func.count().desc())
            .limit(8)
        )
    ).all()
    return {
        "generatedAt": now.isoformat(),
        "activeUsers": int(active or 0),
        "eventsLast5m": int(recent or 0),
        "eventsLast1h": int(hourly or 0),
        "topProductsNow": [{"slug": row.slug, "views": int(row.views)} for row in top_rows],
    }


@admin.get("/products")
async def product_performance(
    session: AsyncSession = Depends(get_session),
    days: int = Query(default=30, ge=1, le=365),
) -> dict[str, object]:
    """Views, bag adds and sold units for every product seen in the window."""
    since = _window(days)

    async def counts(event_type: str) -> dict[str, int]:
        rows = (
            await session.execute(
                select(
                    AnalyticsEvent.product_slug.label("slug"),
                    func.count().label("count"),
                )
                .where(
                    AnalyticsEvent.created_at >= since,
                    AnalyticsEvent.type == event_type,
                    AnalyticsEvent.product_slug.is_not(None),
                )
                .group_by("slug")
            )
        ).all()
        return {row.slug: int(row.count) for row in rows}

    views = await counts("product_view")
    adds = await counts("add_to_bag")
    sold_rows = (
        await session.execute(
            select(
                Product.slug.label("slug"),
                func.sum(OrderItem.quantity).label("units"),
                func.sum(OrderItem.unit_price_minor * OrderItem.quantity).label("revenue"),
            )
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(ProductVariant, ProductVariant.id == OrderItem.variant_id)
            .join(Product, Product.id == ProductVariant.product_id)
            .where(Order.created_at >= since)
            .group_by(Product.slug)
        )
    ).all()
    # Keyed by product slug, like `views` and `adds`. Grouping by the free-text
    # product_name produced keys that never matched, so units and revenue were
    # always reported as zero.
    sold = {
        row.slug: {"units": int(row.units or 0), "revenue": int(row.revenue or 0)}
        for row in sold_rows
    }

    slugs = sorted(set(views) | set(adds) | set(sold))
    rows = []
    for slug in slugs:
        units = sold.get(slug, {}).get("units", 0)
        rows.append(
            {
                "slug": slug,
                "name": slug.replace("-", " ").replace("hoodie", "").strip().title(),
                "views": views.get(slug, 0),
                "adds": adds.get(slug, 0),
                "units": units,
                "revenueMinor": sold.get(slug, {}).get("revenue", 0),
                "viewToBagRate": round(adds.get(slug, 0) / views[slug], 4)
                if views.get(slug)
                else 0,
            }
        )
    rows.sort(key=lambda row: (row["views"], row["units"]), reverse=True)
    return {"days": days, "generatedAt": datetime.now(UTC).isoformat(), "products": rows}


@admin.get("/series")
async def event_series(
    session: AsyncSession = Depends(get_session),
    days: int = Query(default=30, ge=1, le=365),
) -> dict[str, object]:
    """Daily first-party event counts for the dashboard trend chart."""
    since = _window(days)
    rows = (
        await session.execute(
            select(
                func.date_trunc("day", AnalyticsEvent.created_at).label("day"),
                AnalyticsEvent.type,
                func.count().label("count"),
            )
            .where(AnalyticsEvent.created_at >= since)
            .group_by("day", AnalyticsEvent.type)
            .order_by("day")
        )
    ).all()
    buckets: dict[str, dict[str, int | str]] = {}
    for row in rows:
        key = row.day.strftime("%Y-%m-%d")
        bucket = buckets.setdefault(
            key,
            {"date": key, "views": 0, "adds": 0, "searches": 0, "sessions": 0},
        )
        if row.type in {"product_view", "page_view", "drop_view"}:
            bucket["views"] += int(row.count)
        elif row.type in {"add_to_bag", "drop_add"}:
            bucket["adds"] += int(row.count)
        elif row.type == "search":
            bucket["searches"] += int(row.count)
        else:
            bucket["sessions"] += int(row.count)
    return {"days": days, "points": [buckets[key] for key in sorted(buckets)]}
