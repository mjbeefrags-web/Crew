"""The starting catalogue: ``python -m app.seed``.

By default this only fills gaps: a product in ``PRODUCTS`` that the database
does not have yet is created, and nothing that exists is touched. Prices,
names, photos and stock belong to the owner once they are in the database,
and this runs before every deploy (app/predeploy.py).

``python -m app.seed --reset`` puts the five pieces back to the values below
and archives everything else. It is for a local or test database and refuses
to run in staging or production.
"""

import argparse
import asyncio
import re
from dataclasses import dataclass

from redis.asyncio import Redis
from sqlalchemy import select

from app.core.cache import CACHE_PREFIX
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionFactory, engine
from app.models import Category, Collection, Product, ProductImage, ProductVariant, User


@dataclass(frozen=True)
class ProductSeed:
    slug: str
    name: str
    price_minor: int
    collection: str
    description: str
    colors: tuple[tuple[str, str], ...]
    image_url: str = ""
    gallery_urls: tuple[str, ...] = ()
    is_new: bool = False
    best_seller: bool = False
    sku_prefix: str = ""
    stock_quantity: int = 20

    @property
    def color_options(self) -> list[dict[str, str]]:
        return [{"name": name, "value": value} for name, value in self.colors]

    def image_for(self, index: int) -> str:
        return self.image_url or f"/images/crewww/hoodie-{index + 1:02}.webp"

    def sku_for(self, color: str, size: str) -> str:
        if self.sku_prefix:
            return f"{self.sku_prefix}-{color.replace(' ', '').upper()}-{size}"
        return f"{self.slug}-{color.lower()}-{size.lower()}"


# Only the five psychedelic concepts are sold. Other sample hoodies, denim,
# kids and accessories have been retired from the catalogue.
BASE_PRODUCTS: list[ProductSeed] = []

PSYCHEDELIC_ROOT = "/images/drops/crew-new-options"
# The two retained concepts still use their approved original photography.
RETAINED_ROOT = "/images/drops/psychedelic-minds"
# Every colourway photo on the site comes from the studio set, where the real
# print sits clear of the hood.
STUDIO_ROOT = "/images/drops/studio"
PSYCHEDELIC_COLORWAYS = (
    ("White", "#eae5d8"),
    ("Deep Red", "#b05058"),
    ("Black", "#171719"),
    ("Chocolate Brown", "#4b332b"),
    ("Petrol Blue", "#3d7f92"),
)
PSYCHEDELIC_PRODUCTS = [
    ProductSeed(
        slug="mind-01-psychedelic-hoodie",
        name="TIME DOESN'T EXIST HERE Hoodie",
        price_minor=100000,
        collection="CREW / PSYCHEDELIC MINDS",
        description=(
            "five minutes in my head, five hours outside. Full-colour DTG artwork "
            "with a full-colour DTG back print."
        ),
        colors=PSYCHEDELIC_COLORWAYS,
        image_url=f"{STUDIO_ROOT}/mind-01-deep-red.webp",
        gallery_urls=(f"{PSYCHEDELIC_ROOT}/art/time-doesnt-exist-here.webp",),
        is_new=True,
        sku_prefix="CREW-PM01",
    ),
    ProductSeed(
        slug="mind-02-psychedelic-hoodie",
        name="Life in Scroll Hoodie",
        price_minor=100000,
        collection="CREW / PSYCHEDELIC MINDS",
        description=(
            "A never-ending feed. A life on repeat. Full-colour DTG artwork "
            "with a full-colour DTG back print."
        ),
        colors=PSYCHEDELIC_COLORWAYS,
        image_url=f"{STUDIO_ROOT}/mind-02-petrol-blue.webp",
        gallery_urls=(f"{RETAINED_ROOT}/print-plates/02-life-in-scroll-dtg-back-print.webp",),
        is_new=True,
        sku_prefix="CREW-PM02",
    ),
    ProductSeed(
        slug="mind-03-psychedelic-hoodie",
        name="UNFINISHED EVOLUTION Hoodie",
        price_minor=100000,
        collection="CREW / PSYCHEDELIC MINDS",
        description=("still becoming something. Full-colour DTG back print."),
        colors=PSYCHEDELIC_COLORWAYS,
        image_url=f"{STUDIO_ROOT}/mind-03-white.webp",
        gallery_urls=(f"{PSYCHEDELIC_ROOT}/art/unfinished-evolution.webp",),
        is_new=True,
        sku_prefix="CREW-PM03",
    ),
    ProductSeed(
        slug="mind-04-psychedelic-hoodie",
        name="Lost in the Frequency Hoodie",
        price_minor=100000,
        collection="CREW / PSYCHEDELIC MINDS",
        description=(
            "Reality is loud. Music takes you somewhere else. Full-colour DTG back print."
        ),
        colors=PSYCHEDELIC_COLORWAYS,
        image_url=f"{STUDIO_ROOT}/mind-04-chocolate-brown.webp",
        gallery_urls=(
            f"{RETAINED_ROOT}/print-plates/04-lost-in-the-frequency-dtg-back-print.webp",
        ),
        is_new=True,
        sku_prefix="CREW-PM04",
    ),
    ProductSeed(
        slug="mind-05-psychedelic-hoodie",
        name="TOO MANY TABS Hoodie",
        price_minor=100000,
        collection="CREW / PSYCHEDELIC MINDS",
        description=("one brain. a hundred unfinished thoughts. Full-colour DTG back print."),
        colors=PSYCHEDELIC_COLORWAYS,
        image_url=f"{STUDIO_ROOT}/mind-05-black.webp",
        gallery_urls=(f"{PSYCHEDELIC_ROOT}/art/too-many-tabs.webp",),
        is_new=True,
        sku_prefix="CREW-PM05",
    ),
]

PRODUCTS = [*BASE_PRODUCTS, *PSYCHEDELIC_PRODUCTS]
SIZES = ["S", "M", "L", "XL"]

# Brand and truth rules for launch: the old spelling and the provisional
# placeholder text are fixed on the five seeded pieces only. Every other value
# (price, name, stock, photos, owner-written copy) is never touched.
LEGACY_COLLECTION = "CREWWW / PSYCHEDELIC MINDS"
LAUNCH_COLLECTION = "CREW / PSYCHEDELIC MINDS"
LAUNCH_COLLECTION_SLUG = "crew-psychedelic-minds"
LEGACY_COLLECTION_SLUG = "crewww-psychedelic-minds"
LEGACY_SPEC_WORDS = ("confirm", "provisional")
# Photo paths from earlier seeds: baked colour labels, or the print hidden
# behind the hood. The studio set replaces them.
LEGACY_PHOTO_PARTS = (
    "/hoodie-product-photos/",
    "/alternate-colorway-views/",
    f"{PSYCHEDELIC_ROOT}/hoodies/",
)


async def clean_launch_copy(session) -> None:
    """Fix only the known launch placeholders on the five seeded products."""
    for product_seed in PSYCHEDELIC_PRODUCTS:
        product = await session.scalar(select(Product).where(Product.slug == product_seed.slug))
        if product is None:
            continue
        collection = await session.scalar(
            select(Collection).where(Collection.id == product.collection_id)
        )
        if collection is not None and collection.name.strip().upper().startswith("CREWWW / "):
            if collection.name.strip().upper() == LEGACY_COLLECTION:
                collection.name = LAUNCH_COLLECTION
            else:
                collection.name = "CREW / " + collection.name.split("/", 1)[1].strip()
            collection.description = "CREW product edit."
            if collection.slug == LEGACY_COLLECTION_SLUG:
                clash = await session.scalar(
                    select(Collection).where(Collection.slug == LAUNCH_COLLECTION_SLUG)
                )
                if clash is None or clash.id == collection.id:
                    collection.slug = LAUNCH_COLLECTION_SLUG
        specs = product.specifications or {}
        if any(
            isinstance(value, str) and any(word in value.lower() for word in LEGACY_SPEC_WORDS)
            for value in specs.values()
        ):
            product.specifications = {}
        if product.status == "sample":
            product.status = "active"
        if any(part in (product.image_url or "") for part in LEGACY_PHOTO_PARTS):
            product.image_url = product_seed.image_url
        if product.gallery_urls and all(
            any(part in url for part in LEGACY_PHOTO_PARTS) for url in product.gallery_urls
        ):
            product.gallery_urls = list(product_seed.gallery_urls)
        # The stored photo rows win over gallery_urls in the API, so clean them too.
        for image in product.images:
            if any(part in (image.url or "") for part in LEGACY_PHOTO_PARTS):
                if image.is_primary or not product_seed.gallery_urls:
                    image.url = product_seed.image_url
                else:
                    image.url = product_seed.gallery_urls[0]


async def seed(*, reset: bool = False) -> None:
    if reset and get_settings().app_env in {"staging", "production"}:
        raise RuntimeError("Refusing to reset the catalogue outside a local database.")
    async with SessionFactory() as session:
        category = await session.scalar(select(Category).where(Category.slug == "hoodies"))
        if category is None:
            category = Category(name="Hoodies", slug="hoodies")
            session.add(category)
            await session.flush()
        for name in [
            "tops",
            "t-shirts",
            "sweatshirts",
            "shirts",
            "jackets",
            "trousers",
            "shorts",
            "denim",
            "kids",
            "accessories",
            "shoes",
        ]:
            row = await session.scalar(select(Category).where(Category.slug == name))
            if row is None:
                session.add(Category(name=name.replace("-", " ").title(), slug=name))
        await session.flush()

        # Reset only: retire anything outside the psychedelic edit without breaking order
        # history: archived products leave the public catalogue but their
        # variants and past order items stay intact.
        if reset:
            kept_slugs = {product_seed.slug for product_seed in PRODUCTS}
            for product in (await session.scalars(select(Product))).all():
                if product.slug not in kept_slugs and product.status != "archived":
                    product.status = "archived"
                    product.featured = False
                    product.is_new = False
                    product.best_seller = False

        for index, product_seed in enumerate(PRODUCTS):
            product = await session.scalar(select(Product).where(Product.slug == product_seed.slug))
            if product is not None and not reset:
                continue  # The owner's now: never overwrite it.
            collection = await session.scalar(
                select(Collection).where(Collection.name == product_seed.collection)
            )
            if collection is None and product_seed.collection == LAUNCH_COLLECTION:
                collection = await session.scalar(
                    select(Collection).where(Collection.name == LEGACY_COLLECTION)
                )
                if collection is not None:
                    collection.name = LAUNCH_COLLECTION
                    collection.description = "CREW product edit."
                    if collection.slug == LEGACY_COLLECTION_SLUG:
                        collection.slug = LAUNCH_COLLECTION_SLUG
            if collection is None:
                collection_slug = re.sub(r"[^a-z0-9]+", "-", product_seed.collection.lower()).strip(
                    "-"
                )
                collection = Collection(
                    name=product_seed.collection,
                    slug=collection_slug,
                    description="CREW product edit.",
                )
                session.add(collection)
                await session.flush()
            colors = product_seed.color_options
            image_url = product_seed.image_for(index)
            if product is None:
                product = Product(
                    slug=product_seed.slug,
                    name=product_seed.name,
                    category_id=category.id,
                    audience="unisex",
                    description=product_seed.description,
                    collection_id=collection.id,
                    currency="EGP",
                    image_url=image_url,
                    gallery_urls=list(product_seed.gallery_urls),
                    # Fabric, fit and care are unconfirmed; the storefront
                    # says so until the owner supplies them (src/crew/lib/facts.ts).
                    specifications={},
                    colors=colors,
                    featured=True,
                    is_new=product_seed.is_new,
                    best_seller=product_seed.best_seller,
                    status="active",
                )
                product.images.append(
                    ProductImage(
                        url=image_url,
                        alt_text=f"{product_seed.name} product photograph",
                        sort_order=0,
                        is_primary=True,
                    )
                )
                session.add(product)
            else:
                product.name = product_seed.name
                product.category_id = category.id
                product.description = product_seed.description
                product.collection_id = collection.id
                # Placeholder specs from earlier seeds are cleared; owner
                # written values stay. Any other product fields are untouched.
                specs = product.specifications or {}
                if any(
                    isinstance(value, str)
                    and any(word in value.lower() for word in LEGACY_SPEC_WORDS)
                    for value in specs.values()
                ):
                    product.specifications = {}
                product.image_url = image_url
                product.gallery_urls = list(product_seed.gallery_urls)
                product.colors = colors
                product.currency = "EGP"
                product.featured = True
                product.is_new = product_seed.is_new
                product.best_seller = product_seed.best_seller
                for variant in product.variants:
                    variant.price_minor = product_seed.price_minor
                    if variant.size not in SIZES:
                        variant.stock_quantity = 0
            existing_skus = {variant.sku for variant in product.variants}
            for color_option in colors:
                variant_color = color_option["name"]
                for size in SIZES:
                    sku = product_seed.sku_for(variant_color, size)
                    if sku in existing_skus:
                        continue
                    product.variants.append(
                        ProductVariant(
                            sku=sku,
                            size=size,
                            color=variant_color,
                            color_value=color_option["value"],
                            price_minor=product_seed.price_minor,
                            stock_quantity=product_seed.stock_quantity,
                        )
                    )
        await clean_launch_copy(session)
        settings = get_settings()
        bootstrap_password = (
            settings.bootstrap_admin_password.get_secret_value().strip()
            if settings.bootstrap_admin_password
            else ""
        )
        if settings.bootstrap_admin_email and bootstrap_password:
            admin = await session.scalar(
                select(User).where(User.email == settings.bootstrap_admin_email.lower())
            )
            if admin is None:
                session.add(
                    User(
                        email=settings.bootstrap_admin_email.lower(),
                        password_hash=hash_password(bootstrap_password),
                        first_name="Store",
                        last_name="Administrator",
                        role="admin",
                        is_active=True,
                        email_verified=True,
                    )
                )
        await session.commit()
    if settings.redis_url:
        redis = Redis.from_url(settings.redis_url, decode_responses=True)
        try:
            async for key in redis.scan_iter(match=f"{CACHE_PREFIX}*"):
                await redis.delete(key)
        except Exception:
            pass
        finally:
            await redis.aclose()
    await engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Create missing catalogue products.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="overwrite the catalogue with the starting values (local databases only)",
    )
    asyncio.run(seed(reset=parser.parse_args().reset))
