"""The deploy step may add missing products, never overwrite the owner's."""

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app import seed as seed_module
from app.core.config import Settings
from app.db.base import Base
from app.models import Category, Collection, Product


@pytest_asyncio.fixture
async def sessions(monkeypatch, tmp_path):
    engine = create_async_engine(f"sqlite+aiosqlite:///{(tmp_path / 'seed.db').as_posix()}")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    settings = Settings(_env_file=None, database_url="sqlite+aiosqlite:///:memory:", redis_url="")
    monkeypatch.setattr(seed_module, "SessionFactory", factory)
    monkeypatch.setattr(seed_module, "engine", engine)
    monkeypatch.setattr(seed_module, "get_settings", lambda: settings)
    yield factory
    await engine.dispose()


async def _owner_edits(sessions) -> str:
    """Change a price and a name, unflag it, and add a new product."""
    slug = seed_module.PRODUCTS[0].slug
    async with sessions() as session:
        product = await session.scalar(select(Product).where(Product.slug == slug))
        product.name = "Renamed by the owner"
        product.featured = False
        for variant in product.variants:
            variant.price_minor = 125000
            variant.stock_quantity = 3
        category = await session.scalar(select(Category).where(Category.slug == "hoodies"))
        session.add(
            Product(
                slug="owner-made",
                name="Owner made",
                category_id=category.id,
                audience="unisex",
                description="New piece",
                currency="EGP",
                status="active",
            )
        )
        await session.commit()
    return slug


async def _read(sessions, slug: str) -> Product:
    async with sessions() as session:
        return await session.scalar(select(Product).where(Product.slug == slug))


async def test_first_seed_creates_the_catalogue(sessions) -> None:
    await seed_module.seed()
    async with sessions() as session:
        products = (await session.scalars(select(Product))).all()
    assert {p.slug for p in products} == {p.slug for p in seed_module.PRODUCTS}
    assert all(len(p.variants) == 20 for p in products)


async def test_owner_edits_survive_the_next_deploy(sessions) -> None:
    await seed_module.seed()
    slug = await _owner_edits(sessions)
    await seed_module.seed()
    product = await _read(sessions, slug)
    assert product.name == "Renamed by the owner"
    assert product.featured is False
    assert {(v.price_minor, v.stock_quantity) for v in product.variants} == {(125000, 3)}
    assert (await _read(sessions, "owner-made")).status == "active"


async def test_a_removed_variant_is_not_brought_back(sessions) -> None:
    await seed_module.seed()
    slug = seed_module.PRODUCTS[0].slug
    async with sessions() as session:
        product = await session.scalar(select(Product).where(Product.slug == slug))
        await session.delete(product.variants[0])
        await session.commit()
    await seed_module.seed()
    assert len((await _read(sessions, slug)).variants) == 19


async def test_reset_restores_the_starting_catalogue(sessions) -> None:
    await seed_module.seed()
    slug = await _owner_edits(sessions)
    await seed_module.seed(reset=True)
    product = await _read(sessions, slug)
    assert product.name == seed_module.PRODUCTS[0].name
    assert {v.price_minor for v in product.variants} == {100000}
    assert (await _read(sessions, "owner-made")).status == "archived"


async def test_launch_placeholders_are_cleaned_and_owner_edits_kept(sessions) -> None:
    await seed_module.seed()
    slug = seed_module.PRODUCTS[0].slug
    async with sessions() as session:
        product = await session.scalar(select(Product).where(Product.slug == slug))
        collection = await session.scalar(
            select(Collection).where(Collection.id == product.collection_id)
        )
        product.name = "Renamed by the owner"
        product.status = "sample"
        product.specifications = {"material": "Cotton fleece (confirm final composition)"}
        product.image_url = (
            "/images/drops/psychedelic-minds/alternate-colorway-views/01-out-of-focus-view-a.webp"
        )
        product.gallery_urls = [
            "/images/drops/psychedelic-minds/hoodie-product-photos/01-out-of-focus-hoodie.webp"
        ]
        product.images[0].url = (
            "/images/drops/crew-new-options/hoodies/time-doesnt-exist-here-black.webp"
        )
        collection.name = "CREWWW / PSYCHEDELIC MINDS"
        collection.slug = "crewww-psychedelic-minds"
        await session.commit()
    await seed_module.seed()
    product = await _read(sessions, slug)
    assert product.name == "Renamed by the owner"
    assert product.status == "active"
    assert product.specifications == {}
    assert product.image_url == seed_module.PRODUCTS[0].image_url
    assert product.gallery_urls == list(seed_module.PRODUCTS[0].gallery_urls)
    assert product.images[0].url == seed_module.PRODUCTS[0].image_url
    async with sessions() as session:
        collection = await session.scalar(
            select(Collection).where(Collection.id == product.collection_id)
        )
        assert collection.name == "CREW / PSYCHEDELIC MINDS"
        assert collection.slug == "crew-psychedelic-minds"


@pytest.mark.parametrize("env", ["staging", "production"])
async def test_reset_refuses_to_run_outside_a_local_database(sessions, monkeypatch, env) -> None:
    await seed_module.seed()
    slug = await _owner_edits(sessions)
    live = Settings(_env_file=None, database_url="sqlite+aiosqlite:///:memory:").model_copy(
        update={"app_env": env}
    )
    monkeypatch.setattr(seed_module, "get_settings", lambda: live)
    with pytest.raises(RuntimeError, match="Refusing"):
        await seed_module.seed(reset=True)
    assert (await _read(sessions, slug)).name == "Renamed by the owner"
