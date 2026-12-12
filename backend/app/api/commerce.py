import secrets
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.api.deps import current_user, get_redis, optional_user
from app.core import egypt
from app.core.config import Settings, get_settings
from app.core.errors import api_error
from app.core.ratelimit import limit_form
from app.core.security import digest_token
from app.db.session import get_session
from app.integrations import bosta, discord
from app.integrations.email import ConsoleEmailProvider, EmailProvider, get_email_provider
from app.integrations.order_email import send_order_email
from app.models import (
    Cart,
    CartItem,
    ContactMessage,
    InventoryAdjustment,
    InventoryReservation,
    Order,
    OrderItem,
    Payment,
    Product,
    ProductVariant,
    User,
    Wishlist,
    WishlistItem,
)
from app.schemas import (
    CartLineIn,
    CartOut,
    CartQuantityIn,
    CheckoutIn,
    ContactIn,
    NewsletterIn,
    OrderOut,
)

router = APIRouter(tags=["commerce"])
COOKIE_NAME = "crewww_cart"


def product_filter(product_id: str):
    """Accept either a database UUID or a stable catalog slug.

    The psychedelic room uses canonical slugs from the shared frontend concept
    data, while ProductPage uses the UUID returned by the catalog API.
    """
    try:
        return Product.id == UUID(product_id)
    except ValueError:
        return Product.slug == product_id


async def get_or_create_cart(
    request: Request,
    response: Response,
    session: AsyncSession,
    user: User | None,
    settings: Settings,
) -> Cart:
    if user:
        cart = await session.scalar(
            select(Cart)
            .where(Cart.user_id == user.id)
            .options(
                selectinload(Cart.items)
                .joinedload(CartItem.variant)
                .joinedload(ProductVariant.product)
            )
        )
        if cart is None:
            cart = Cart(user_id=user.id)
            try:
                session.add(cart)
                await session.commit()
                await session.refresh(cart)
            except IntegrityError:
                # Another concurrent request created the cart first.
                await session.rollback()
                cart = await session.scalar(select(Cart).where(Cart.user_id == user.id))
                if cart is None:
                    raise
        return cart
    token = request.cookies.get(COOKIE_NAME)
    cart = None
    if token:
        cart = await session.scalar(
            select(Cart)
            .where(Cart.guest_token_hash == digest_token(token))
            .options(
                selectinload(Cart.items)
                .joinedload(CartItem.variant)
                .joinedload(ProductVariant.product)
            )
        )
    if cart is None:
        token = secrets.token_urlsafe(32)
        cart = Cart(guest_token_hash=digest_token(token))
        try:
            session.add(cart)
            await session.commit()
            await session.refresh(cart)
        except IntegrityError:
            await session.rollback()
            cart = await session.scalar(
                select(Cart).where(Cart.guest_token_hash == digest_token(token))
            )
            if cart is None:
                raise
        response.set_cookie(
            COOKIE_NAME,
            token,
            max_age=60 * 60 * 24 * 30,
            httponly=True,
            secure=settings.cookie_secure,
            samesite="lax",
            path="/api/v1",
        )
    return cart


async def get_cart_items(session: AsyncSession, cart_id: UUID) -> list[CartItem]:
    return list(
        (
            await session.scalars(
                select(CartItem)
                .where(CartItem.cart_id == cart_id)
                .options(joinedload(CartItem.variant).joinedload(ProductVariant.product))
            )
        ).all()
    )


def cart_payload(cart: Cart, items: list[CartItem]) -> CartOut:
    currency = items[0].variant.product.currency if items else "EGP"
    rows = []
    subtotal = 0
    for item in items:
        variant, product = item.variant, item.variant.product
        price = variant.sale_price_minor or variant.price_minor
        subtotal += price * item.quantity
        rows.append(
            {
                "id": item.id,
                "variant_id": variant.id,
                "sku": variant.sku,
                "product_id": product.id,
                "product_name": product.name,
                "image_url": product.image_url,
                "size": variant.size,
                "color": variant.color,
                "quantity": item.quantity,
                "unit_price_minor": price,
                "currency": product.currency,
            }
        )
    return CartOut(id=cart.id, items=rows, subtotal_minor=subtotal, currency=currency)


@router.get("/cart", response_model=CartOut)
async def read_cart(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
) -> CartOut:
    cart = await get_or_create_cart(request, response, session, user, settings)
    return cart_payload(cart, await get_cart_items(session, cart.id))


@router.delete("/cart", response_model=CartOut)
async def empty_cart(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
) -> CartOut:
    cart = await get_or_create_cart(request, response, session, user, settings)
    for item in await get_cart_items(session, cart.id):
        await session.delete(item)
    await session.commit()
    return cart_payload(cart, [])


@router.post("/cart/items", response_model=CartOut)
async def add_cart_item(
    payload: CartLineIn,
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
) -> CartOut:
    cart = await get_or_create_cart(request, response, session, user, settings)
    # No row lock here. Adding to a bag does not change stock: checkout takes
    # the lock and re-validates before decrementing. Locking the variant made
    # every concurrent add for a popular size wait behind the others, which
    # showed up as multi-second latency on a drop. The stock check below is a
    # best-effort early rejection; the authoritative one happens under the
    # checkout lock.
    variant = await session.scalar(
        select(ProductVariant)
        .join(Product)
        .where(
            product_filter(payload.product_id),
            Product.status.in_(["active", "sample"]),
            ProductVariant.size == payload.size,
            ProductVariant.color == payload.color,
        )
    )
    if variant is None:
        raise api_error(404, "variant_unavailable", "That size and color are not available.")
    if variant.stock_quantity < payload.quantity:
        raise api_error(409, "insufficient_stock", "There is not enough stock for that quantity.")
    item = await session.scalar(
        select(CartItem).where(CartItem.cart_id == cart.id, CartItem.variant_id == variant.id)
    )
    if item:
        if item.quantity + payload.quantity > 20:
            raise api_error(422, "quantity_limit", "A cart line can contain at most 20 pieces.")
        item.quantity += payload.quantity
    else:
        session.add(CartItem(cart_id=cart.id, variant_id=variant.id, quantity=payload.quantity))
    await session.commit()
    return cart_payload(cart, await get_cart_items(session, cart.id))


@router.patch("/cart/items/{item_id}", response_model=CartOut)
async def update_cart_item(
    item_id: UUID,
    payload: CartQuantityIn,
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
) -> CartOut:
    cart = await get_or_create_cart(request, response, session, user, settings)
    item = await session.scalar(
        select(CartItem)
        .where(CartItem.id == item_id, CartItem.cart_id == cart.id)
        .options(joinedload(CartItem.variant))
    )
    if item is None:
        raise api_error(404, "cart_item_not_found", "Cart item not found.")
    if item.variant.stock_quantity < payload.quantity:
        raise api_error(409, "insufficient_stock", "There is not enough stock for that quantity.")
    item.quantity = payload.quantity
    await session.commit()
    return cart_payload(cart, await get_cart_items(session, cart.id))


@router.delete("/cart/items/{item_id}", response_model=CartOut)
async def remove_cart_item(
    item_id: UUID,
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
) -> CartOut:
    cart = await get_or_create_cart(request, response, session, user, settings)
    item = await session.scalar(
        select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id)
    )
    if item:
        await session.delete(item)
        await session.commit()
    return cart_payload(cart, await get_cart_items(session, cart.id))


@router.get("/wishlist")
async def read_wishlist(
    session: AsyncSession = Depends(get_session), user: User = Depends(current_user)
) -> list[str]:
    wishlist = await session.scalar(
        select(Wishlist).where(Wishlist.user_id == user.id).options(selectinload(Wishlist.items))
    )
    return [str(item.product_id) for item in wishlist.items] if wishlist else []


@router.put("/wishlist/{product_id}", status_code=204)
async def save_wishlist(
    product_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(current_user),
) -> None:
    product = await session.scalar(
        select(Product).where(Product.id == product_id, Product.status.in_(["active", "sample"]))
    )
    if product is None:
        raise api_error(404, "product_not_found", "Product not found.")
    wishlist = await session.scalar(
        select(Wishlist).where(Wishlist.user_id == user.id).options(selectinload(Wishlist.items))
    )
    if wishlist is None:
        wishlist = Wishlist(user_id=user.id, items=[])
        session.add(wishlist)
        await session.flush()
    existing = await session.scalar(
        select(WishlistItem.id).where(
            WishlistItem.wishlist_id == wishlist.id, WishlistItem.product_id == product_id
        )
    )
    if existing is None:
        session.add(WishlistItem(wishlist_id=wishlist.id, product_id=product_id))
    await session.commit()


@router.delete("/wishlist/{product_id}", status_code=204)
async def remove_wishlist(
    product_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(current_user),
) -> None:
    wishlist = await session.scalar(select(Wishlist).where(Wishlist.user_id == user.id))
    if wishlist:
        item = await session.scalar(
            select(WishlistItem).where(
                WishlistItem.wishlist_id == wishlist.id, WishlistItem.product_id == product_id
            )
        )
        if item:
            await session.delete(item)
            await session.commit()


def order_payload(order: Order) -> OrderOut:
    payment_status = order.payments[0].status if order.payments else "pending"
    return OrderOut(
        id=order.id,
        created_at=order.created_at,
        status=order.status,
        email=order.email,
        phone=order.phone or "",
        courier_tracking=order.courier_tracking or "",
        courier_state=order.courier_state or "",
        currency=order.currency,
        subtotal_minor=order.subtotal_minor,
        delivery_minor=order.delivery_minor,
        total_minor=order.total_minor,
        items=[
            {
                "product_name": item.product_name,
                "sku": item.sku,
                "size": item.size,
                "color": item.color,
                "unit_price_minor": item.unit_price_minor,
                "quantity": item.quantity,
            }
            for item in order.items
        ],
        payment_status=payment_status,
        shipping_address=dict(order.shipping_address or {}),
    )


@router.post("/checkout", response_model=OrderOut, status_code=201)
async def checkout(
    payload: CheckoutIn,
    request: Request,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=12, max_length=100),
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
    mailer: EmailProvider = Depends(get_email_provider),
) -> OrderOut:
    owner_id = user.id if user else None
    existing = await session.scalar(
        select(Order)
        .where(Order.idempotency_key == idempotency_key)
        .options(selectinload(Order.items), selectinload(Order.payments))
    )
    if existing:
        request_guest_hash = (
            digest_token(request.cookies[COOKIE_NAME]) if request.cookies.get(COOKIE_NAME) else None
        )
        if existing.user_id != owner_id or (
            owner_id is None and existing.guest_token_hash != request_guest_hash
        ):
            raise api_error(409, "idempotency_conflict", "This checkout key was already used.")
        return order_payload(existing)
    await session.rollback()
    try:
        async with session.begin():
            variants: list[tuple[ProductVariant, Product, int]] = []
            for line in payload.lines:
                variant = await session.scalar(
                    select(ProductVariant)
                    .join(Product)
                    .where(
                        product_filter(line.product_id),
                        Product.status.in_(["active", "sample"]),
                        ProductVariant.size == line.size,
                        ProductVariant.color == line.color,
                    )
                    .with_for_update()
                )
                if variant is None:
                    raise api_error(
                        409,
                        "variant_unavailable",
                        "A selected product variant is no longer available.",
                    )
                product = await session.get(Product, variant.product_id)
                if product is None or variant.stock_quantity < line.quantity:
                    raise api_error(
                        409, "insufficient_stock", "A selected product does not have enough stock."
                    )
                variants.append((variant, product, line.quantity))
            currencies = {product.currency for _, product, _ in variants}
            if len(currencies) != 1:
                raise api_error(
                    409, "currency_mismatch", "Products in one order must use a single currency."
                )
            currency = currencies.pop()
            subtotal = sum(
                (variant.sale_price_minor or variant.price_minor) * quantity
                for variant, _, quantity in variants
            )
            delivery = (
                1600 if payload.delivery_method == "express" else (0 if subtotal >= 10000 else 700)
            )
            guest_token = request.cookies.get(COOKIE_NAME)
            order = Order(
                user_id=owner_id,
                guest_token_hash=digest_token(guest_token)
                if guest_token and user is None
                else None,
                idempotency_key=idempotency_key,
                email=payload.shipping.email.lower(),
                first_name=payload.shipping.first_name,
                last_name=payload.shipping.last_name,
                phone=payload.shipping.phone,
                shipping_address=payload.shipping.model_dump(
                    exclude={"first_name", "last_name", "email", "phone"}
                ),
                currency=currency,
                subtotal_minor=subtotal,
                delivery_minor=delivery,
                total_minor=subtotal + delivery,
                status="pending_payment",
                items=[],
                payments=[],
            )
            session.add(order)
            await session.flush()
            for variant, product, quantity in variants:
                variant.stock_quantity -= quantity
                session.add(
                    InventoryAdjustment(
                        variant_id=variant.id,
                        delta=-quantity,
                        reason=f"Order {order.id} stock allocation",
                        actor_user_id=owner_id,
                    )
                )
                session.add(
                    InventoryReservation(
                        variant_id=variant.id,
                        order_id=order.id,
                        quantity=quantity,
                        status="committed",
                        expires_at=datetime.now(UTC),
                    )
                )
                order.items.append(
                    OrderItem(
                        variant_id=variant.id,
                        product_name=product.name,
                        sku=variant.sku,
                        size=variant.size,
                        color=variant.color,
                        unit_price_minor=variant.sale_price_minor or variant.price_minor,
                        quantity=quantity,
                    )
                )
            guest_token = request.cookies.get(COOKIE_NAME)
            if owner_id:
                cart_id = await session.scalar(select(Cart.id).where(Cart.user_id == owner_id))
            elif guest_token:
                cart_id = await session.scalar(
                    select(Cart.id).where(Cart.guest_token_hash == digest_token(guest_token))
                )
            else:
                cart_id = None
            if cart_id:
                for cart_item in (
                    await session.scalars(select(CartItem).where(CartItem.cart_id == cart_id))
                ).all():
                    await session.delete(cart_item)
            # Cash on delivery: no card is charged. Stock is reserved now and
            # payment is collected when the carton reaches the customer.
            order.payments.append(
                Payment(
                    provider="cash",
                    provider_reference=f"COD-{idempotency_key[:12]}",
                    status="pending",
                    amount_minor=order.total_minor,
                    currency=order.currency,
                )
            )
            order.status = "confirmed"
            await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        existing = await session.scalar(
            select(Order)
            .where(Order.idempotency_key == idempotency_key)
            .options(selectinload(Order.items), selectinload(Order.payments))
        )
        if existing:
            request_guest_hash = (
                digest_token(request.cookies[COOKIE_NAME])
                if request.cookies.get(COOKIE_NAME)
                else None
            )
            if existing.user_id != owner_id or (
                owner_id is None and existing.guest_token_hash != request_guest_hash
            ):
                raise api_error(
                    409, "idempotency_conflict", "This checkout key was already used."
                ) from exc
            return order_payload(existing)
        raise
    await session.refresh(order, attribute_names=["items", "payments"])
    await send_order_email(mailer, order, order.email, settings.post_login_origin)
    # After the customer has their answer: tell the crew, hand to the courier.
    address = order.shipping_address or {}
    discord.notify(
        settings,
        "New order",
        [
            f"`{str(order.id)[:8]}` · {order.first_name} · "
            f"{sum(item.quantity for item in order.items)} piece(s)",
            f"Total {order.total_minor / 100:,.0f} {order.currency}",
            f"Where: {address.get('city', '')}, {address.get('region', '')}".rstrip(", "),
            *(
                [f"Pin: {egypt.map_link(float(address['latitude']), float(address['longitude']))}"]
                if address.get("latitude") is not None and address.get("longitude") is not None
                else []
            ),
        ],
    )
    bosta.hand_over(settings, order.id)
    return order_payload(order)


@router.get("/orders", response_model=list[OrderOut])
async def list_orders(
    session: AsyncSession = Depends(get_session),
    user: User = Depends(current_user),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[OrderOut]:
    # Bounded pages: an account with years of history must not return every
    # order (and its items and payments) in one response.
    rows = (
        await session.scalars(
            select(Order)
            .where(Order.user_id == user.id)
            .options(selectinload(Order.items), selectinload(Order.payments))
            .order_by(Order.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()
    return [order_payload(order) for order in rows]


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: UUID,
    request: Request,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(optional_user),
) -> OrderOut:
    order = await session.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items), selectinload(Order.payments))
    )
    guest_token = request.cookies.get(COOKIE_NAME)
    authorized = order is not None and (
        (user is not None and order.user_id == user.id)
        or (
            user is None
            and guest_token is not None
            and order.guest_token_hash == digest_token(guest_token)
        )
    )
    if not authorized:
        raise api_error(404, "order_not_found", "Order not found.")
    return order_payload(order)


@router.post("/newsletter", status_code=202)
async def newsletter(
    payload: NewsletterIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
    mailer: EmailProvider = Depends(get_email_provider),
) -> dict[str, bool]:
    await limit_form(request, redis, settings, "newsletter")
    from app.models import NewsletterSubscription
    from app.integrations.email import EmailMessage

    existing = await session.scalar(
        select(NewsletterSubscription).where(NewsletterSubscription.email == payload.email.lower())
    )
    if existing is None:
        session.add(NewsletterSubscription(email=payload.email.lower()))
        await session.commit()
    await mailer.send(
        "newsletter_subscription",
        payload.email,
        EmailMessage(
            subject="Welcome to CREW",
            text="Thanks for signing up. You'll hear about drops first.\n\n— CREW",
        ),
    )
    return {"accepted": True}


@router.post("/contact", status_code=202)
async def contact(
    payload: ContactIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
    mailer: EmailProvider = Depends(get_email_provider),
) -> dict[str, bool]:
    await limit_form(request, redis, settings, "contact")
    from app.integrations.email import EmailMessage

    session.add(
        ContactMessage(
            name=payload.name,
            email=payload.email.lower(),
            topic=payload.topic,
            message=payload.message,
        )
    )
    await session.commit()
    # Confirm to the customer
    await mailer.send(
        "contact_message",
        payload.email,
        EmailMessage(
            subject="We received your message",
            text=(
                f"Hi {payload.name},\n\n"
                f"Thanks for reaching out. We got your message about "
                f"{payload.topic.lower()} and will get back to you soon.\n\n"
                f"— CREW"
            ),
        ),
    )
    # Notify the owner
    if settings.email_sender:
        await mailer.send(
            "contact_message",
            settings.email_sender,
            EmailMessage(
                subject=f"Contact: {payload.topic}",
                text=(
                    f"Name: {payload.name}\n"
                    f"Email: {payload.email}\n"
                    f"Topic: {payload.topic}\n\n"
                    f"{payload.message}"
                ),
            ),
        )
    return {"accepted": True}
