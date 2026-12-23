"""Retention job: deletes only what the policy allows, in bounded batches."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app import models  # noqa: F401
from app.core.config import Settings
from app.db.base import Base
from app.maintenance import run
from app.models import (
    AdminAuditLog,
    AnalyticsEvent,
    Cart,
    Category,
    ContactMessage,
    InventoryReservation,
    Order,
    Product,
    ProductVariant,
    RefreshSession,
    User,
)


@pytest.fixture
async def factory():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


def settings() -> Settings:
    return Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///:memory:",
        analytics_retention_days=30,
        guest_cart_retention_days=30,
        contact_retention_days=90,
        audit_log_retention_days=365,
        maintenance_batch_size=100,
    )


async def count(factory, model) -> int:
    async with factory() as session:
        return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def seed(factory) -> None:
    now = datetime.now(UTC)
    old = now - timedelta(days=400)
    fresh = now - timedelta(days=1)
    async with factory() as session:
        user = User(email="keeper@example.com", password_hash="x", updated_at=fresh)
        session.add(user)
        await session.flush()
        session.add_all(
            [
                AnalyticsEvent(session_id="s-old", type="page_view", created_at=old),
                AnalyticsEvent(session_id="s-new", type="page_view", created_at=fresh),
                Cart(guest_token_hash="old-guest", updated_at=old),
                Cart(guest_token_hash="new-guest", updated_at=fresh),
                # A registered customer's cart is not a guest cart: it is only
                # removed when the account is deleted.
                Cart(user_id=user.id, updated_at=old),
                ContactMessage(
                    name="a", email="a@example.com", topic="order", message="hi", created_at=old
                ),
                ContactMessage(
                    name="b", email="b@example.com", topic="order", message="hi", created_at=fresh
                ),
                AdminAuditLog(action="auth.login", created_at=old),
                AdminAuditLog(action="auth.login", created_at=fresh),
                Order(
                    idempotency_key="keep-me",
                    email="keeper@example.com",
                    first_name="A",
                    last_name="B",
                    shipping_address={"line1": "1"},
                    currency="USD",
                    subtotal_minor=100,
                    delivery_minor=0,
                    total_minor=100,
                    created_at=old,
                ),
            ]
        )
        # An expired refresh session for the existing user, and a live one.
        session.add_all(
            [
                RefreshSession(
                    user_id=user.id,
                    token_hash="expired",
                    expires_at=now - timedelta(days=2),
                    revoked_at=None,
                ),
                RefreshSession(
                    user_id=user.id,
                    token_hash="live",
                    expires_at=now + timedelta(days=2),
                    revoked_at=None,
                ),
            ]
        )
        await session.commit()


async def test_dry_run_changes_nothing(factory):
    await seed(factory)
    summary = await run(settings(), dry_run=True, session_factory=factory)
    assert summary["dry_run"] is True
    assert summary["total_deleted"] == 0
    matched = {row["table"]: row["matched"] for row in summary["tables"]}
    assert matched["analytics_events"] == 1
    assert matched["carts"] == 1
    assert matched["contact_messages"] == 1
    assert matched["refresh_sessions"] == 1
    assert matched["admin_audit_log"] == 1
    # Counting must not delete.
    assert await count(factory, AnalyticsEvent) == 2
    assert await count(factory, ContactMessage) == 2


async def test_retention_prunes_only_expired_rows(factory):
    await seed(factory)
    summary = await run(settings(), session_factory=factory)
    assert summary["total_deleted"] >= 5

    assert await count(factory, AnalyticsEvent) == 1
    assert await count(factory, ContactMessage) == 1
    assert await count(factory, AdminAuditLog) == 1
    assert await count(factory, RefreshSession) == 1
    # The expired guest cart is gone; the live guest cart and the registered
    # customer's cart remain.
    assert await count(factory, Cart) == 2
    # Financial records are never touched by retention.
    assert await count(factory, Order) == 1
    assert await count(factory, User) == 1


async def test_only_filter_limits_work(factory):
    await seed(factory)
    await run(settings(), session_factory=factory, only={"analytics_events"})
    assert await count(factory, AnalyticsEvent) == 1
    assert await count(factory, ContactMessage) == 2


async def test_expire_inventory_holds_restores_stock_once(factory):
    from app.maintenance import expire_inventory_holds

    now = datetime.now(UTC)
    async with factory() as session:
        category = Category(name="C", slug="c")
        session.add(category)
        await session.flush()
        product = Product(
            slug="p",
            name="P",
            category_id=category.id,
            audience="unisex",
            description="",
            currency="USD",
            image_url="",
        )
        session.add(product)
        await session.flush()
        variant = ProductVariant(
            product_id=product.id,
            sku="sku-1",
            size="M",
            color="Black",
            price_minor=100,
            stock_quantity=4,  # 5 on shelf, 1 held below
        )
        session.add(variant)
        await session.flush()
        session.add(
            InventoryReservation(
                variant_id=variant.id,
                order_id=None,
                quantity=1,
                status="held",
                expires_at=now - timedelta(minutes=5),
            )
        )
        await session.commit()
        variant_id = variant.id

    async with factory() as session:
        result = await expire_inventory_holds(session, dry_run=False)
        assert result.matched == 1

    async with factory() as session:
        stock = await session.scalar(
            select(ProductVariant.stock_quantity).where(ProductVariant.id == variant_id)
        )
        assert stock == 5  # held unit returned to stock
        status = await session.scalar(select(InventoryReservation.status))
        assert status == "expired"

    # Re-running is a no-op: no double restock.
    async with factory() as session:
        again = await expire_inventory_holds(session, dry_run=False)
        assert again.matched == 0
    async with factory() as session:
        stock = await session.scalar(
            select(ProductVariant.stock_quantity).where(ProductVariant.id == variant_id)
        )
        assert stock == 5


async def test_job_is_idempotent(factory):
    await seed(factory)
    await run(settings(), session_factory=factory)
    second = await run(settings(), session_factory=factory)
    assert second["total_deleted"] == 0


class ClaimingRedis:
    def __init__(self) -> None:
        self.keys: dict[str, str] = {}

    async def set(self, key, value, nx=False, ex=None):
        assert nx and ex
        if key in self.keys:
            return None
        self.keys[key] = value
        return True


async def test_the_daily_cleanup_only_counts_until_it_is_switched_on(factory):
    from app.maintenance import DailyCleanup

    await seed(factory)
    counted = await DailyCleanup(settings(), factory, None).once()
    assert counted is not None and counted["dry_run"] is True
    assert await count(factory, AnalyticsEvent) == 2
    live = settings().model_copy(update={"maintenance_schedule": "on"})
    deleted = await DailyCleanup(live, factory, None).once()
    assert deleted is not None and deleted["dry_run"] is False
    assert await count(factory, AnalyticsEvent) == 1


async def test_the_daily_cleanup_runs_once_a_day_across_restarts(factory):
    from app.maintenance import DailyCleanup

    redis = ClaimingRedis()
    assert await DailyCleanup(settings(), factory, redis).once() is not None
    assert await DailyCleanup(settings(), factory, redis).once() is None


async def test_old_emails_are_cleaned_up_but_never_unsent_ones(factory):
    from app.models import EmailOutbox

    old = datetime.now(UTC) - timedelta(days=45)
    async with factory() as session:
        for status in ("sent", "pending"):
            session.add(
                EmailOutbox(
                    event="x",
                    recipient="a@example.com",
                    status=status,
                    created_at=old,
                    next_attempt_at=old,
                )
            )
        await session.commit()
    await run(settings(), session_factory=factory, only={"email_outbox"})
    async with factory() as session:
        assert (await session.scalars(select(EmailOutbox.status))).all() == ["pending"]
