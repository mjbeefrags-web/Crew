"""Shoppers racing for the same stock, on a real PostgreSQL.

SQLite, which the other tests use, has no row locks, so it can't show any of
this. Set TEST_POSTGRES_URL to a database that may be written to (CI does);
everything happens in a schema of its own, dropped at the end.
"""

from __future__ import annotations

import asyncio
import os
from collections.abc import AsyncIterator
from uuid import UUID, uuid4

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from pydantic import SecretStr
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import Settings, get_settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_session
from app.main import create_app
from app.models import Category, Order, Product, ProductVariant, User
from tests.test_order_fulfilment import SHIPPING

URL = os.getenv("TEST_POSTGRES_URL", "")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_POSTGRES_URL is not set")


class Shop:
    def __init__(self, app, sessions, settings) -> None:
        self.app, self.sessions, self.settings = app, sessions, settings

    def browser(self) -> AsyncClient:
        """Every shopper has their own cookies."""
        return AsyncClient(
            transport=ASGITransport(app=self.app, raise_app_exceptions=False),
            base_url="http://test",
        )

    async def hoodie(self, *sizes: str, stock: int) -> str:
        slug = f"hoodie-{uuid4().hex[:8]}"
        async with self.sessions() as session:
            category = Category(name=slug, slug=slug)
            product = Product(slug=slug, name=slug, category_ref=category, status="active")
            product.variants = [
                ProductVariant(
                    sku=f"{slug}-{size}",
                    size=size,
                    color="Black",
                    price_minor=100000,
                    stock_quantity=stock,
                )
                for size in sizes
            ]
            session.add(product)
            await session.commit()
        return slug

    async def stock(self, slug: str) -> dict[str, int]:
        async with self.sessions() as session:
            rows = await session.execute(
                select(ProductVariant.size, ProductVariant.stock_quantity)
                .join(Product)
                .where(Product.slug == slug)
            )
            return {size: left for size, left in rows}

    async def buy(self, *lines: tuple[str, str]):
        payload = {
            "lines": [
                {"product_id": slug, "size": size, "color": "Black", "quantity": 1}
                for slug, size in lines
            ],
            "shipping": SHIPPING,
        }
        async with self.browser() as shopper:
            return await shopper.post(
                "/api/v1/checkout", json=payload, headers={"Idempotency-Key": str(uuid4())}
            )

    async def add_stock(self, slug: str, size: str, owner: dict[str, str]):
        async with self.sessions() as session:
            variant_id = await session.scalar(
                select(ProductVariant.id)
                .join(Product)
                .where(Product.slug == slug, ProductVariant.size == size)
            )
        async with self.browser() as console:
            return await console.post(
                f"/api/v1/admin/inventory/{variant_id}/adjust",
                json={"delta": 1, "reason": "Found one more"},
                headers=owner,
            )

    async def cancel(self, order_id: str, owner: dict[str, str]):
        async with self.browser() as console:
            return await console.patch(
                f"/api/v1/admin/orders/{order_id}/status",
                json={"status": "cancelled"},
                headers=owner,
            )

    async def owner(self) -> dict[str, str]:
        async with self.sessions() as session:
            user = User(
                email=f"{uuid4().hex}@example.com",
                password_hash="unused",
                first_name="Test",
                last_name="Owner",
                role="owner",
            )
            session.add(user)
            await session.commit()
            token = create_access_token(user.id, user.role, self.settings)
        return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def shop() -> AsyncIterator[Shop]:
    schema = f"locks_{uuid4().hex}"
    engine = create_async_engine(
        URL, pool_size=20, connect_args={"server_settings": {"search_path": schema}}
    )
    async with engine.begin() as connection:
        await connection.execute(text(f"CREATE SCHEMA {schema}"))
        await connection.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    settings = Settings(
        _env_file=None,
        database_url=URL,
        jwt_secret=SecretStr("test-secret-never-return-this-1234567890"),
        frontend_origins="http://test",
        # CI's migration job sets these for staging; this test needs neither.
        app_env="local",
        redis_url="",
        redis_required=False,
        cookie_secure=False,
    )
    app = create_app(settings)
    app.state.session_factory = sessions

    async def override_session():
        async with sessions() as session:
            yield session

    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        async with app.router.lifespan_context(app):
            yield Shop(app, sessions, settings)
    finally:
        async with engine.begin() as connection:
            await connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        await engine.dispose()


async def test_the_same_pieces_in_opposite_order_never_block_each_other(shop):
    a, b = await shop.hoodie("M", stock=100), await shop.hoodie("M", stock=100)
    there, back = [(a, "M"), (b, "M")], [(b, "M"), (a, "M")]
    for _ in range(5):
        answers = await asyncio.gather(*(shop.buy(*lines) for lines in [there, back] * 4))
        assert [r.status_code for r in answers] == [201] * 8
    assert (await shop.stock(a), await shop.stock(b)) == ({"M": 60}, {"M": 60})


async def test_two_sizes_of_one_piece_are_both_counted(shop):
    slug = await shop.hoodie("S", "M", "L", stock=100)
    owner = await shop.owner()
    both = [(slug, "S"), (slug, "M")]
    # Some only want the M, so its stock moves while others wait for the S.
    baskets = [both, [(slug, "M")], both, [(slug, "M")], both, [(slug, "M")]]
    for _ in range(5):
        answers = await asyncio.gather(
            *(shop.buy(*lines) for lines in baskets),
            *(shop.add_stock(slug, "M", owner) for _ in range(4)),
        )
        assert [r.status_code for r in answers] == [201] * 6 + [204] * 4
    assert await shop.stock(slug) == {"S": 85, "M": 90, "L": 100}


async def test_the_last_piece_goes_to_one_shopper(shop):
    slug = await shop.hoodie("M", stock=1)
    answers = await asyncio.gather(*(shop.buy((slug, "M")) for _ in range(8)))
    assert sorted(r.status_code for r in answers) == [201] + [409] * 7
    assert await shop.stock(slug) == {"M": 0}


async def test_cancelling_while_others_buy_the_same_pieces(shop):
    a, b = await shop.hoodie("M", stock=100), await shop.hoodie("M", stock=100)
    there, back = [(a, "M"), (b, "M")], [(b, "M"), (a, "M")]
    owner = await shop.owner()
    placed = [(await shop.buy(*lines)).json()["id"] for lines in [there, back] * 5]
    answers = await asyncio.gather(
        *(shop.cancel(order_id, owner) for order_id in placed),
        *(shop.buy(*lines) for lines in [there, back] * 5),
    )
    assert [r.status_code for r in answers] == [200] * 10 + [201] * 10
    assert (await shop.stock(a), await shop.stock(b)) == ({"M": 90}, {"M": 90})


async def test_cancelling_twice_at_once_returns_the_stock_once(shop):
    slug = await shop.hoodie("M", stock=10)
    owner = await shop.owner()
    order_id = (await shop.buy((slug, "M"))).json()["id"]
    answers = await asyncio.gather(*(shop.cancel(order_id, owner) for _ in range(4)))
    assert sorted(r.status_code for r in answers) == [200, 409, 409, 409]
    assert await shop.stock(slug) == {"M": 10}
    async with shop.sessions() as session:
        assert (await session.get(Order, UUID(order_id))).status == "cancelled"
