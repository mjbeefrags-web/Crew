import re
import secrets
from datetime import UTC, datetime
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
)
from redis.asyncio import Redis
from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.api.deps import current_user, get_redis, shopper
from app.core import egypt
from app.core.cache import invalidate_catalog
from app.core.config import Settings, get_settings
from app.core.errors import api_error
from app.core.ratelimit import limit_form
from app.core.security import digest_token, link_key, valid_link_key
from app.db.session import get_session
from app.integrations import bosta, discord, outbox
from app.integrations.email import EmailMessage, EmailProvider, get_email_provider
from app.integrations.order_email import queue_order_emails, reference
from app.models import (
    Cart,
    CartItem,
    ContactMessage,
    InventoryAdjustment,
    InventoryReservation,
    NewsletterSubscription,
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
    OrderFindIn,
    OrderFoundOut,
    OrderOut,
    UnsubscribeIn,
)

router = APIRouter(tags=["commerce"])
COOKIE_NAME = "crewww_cart"


def product_filter(product_id: str, product=Product):
    """Accept either a database UUID or a stable catalog slug.

    A condition for a query, or a plain yes or no for one loaded `product`.

    The psychedelic room uses canonical slugs from the shared frontend concept
    data, while ProductPage uses the UUID returned by the catalog API.
    """
    try:
        return product.id == UUID(product_id)
    except ValueError:
        return product.slug == product_id


def set_guest_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=60 * 60 * 24 * 30,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/api/v1",
    )


def guest_token(request: Request) -> str:
    """This browser's guest token: the one it has, or a new one.

    A token outlives its cart (carts are cleaned up after a month, or join an
    account at sign-in), and past orders are tied to it, so it is kept.
    """
    token = request.cookies.get(COOKIE_NAME, "")
    return token if len(token) >= 32 else secrets.token_urlsafe(32)


def guest_hash(request: Request) -> str | None:
    token = request.cookies.get(COOKIE_NAME)
    return digest_token(token) if token else None


async def find_cart(request: Request, session: AsyncSession, user: User | None) -> Cart | None:
    if user:
        owner = Cart.user_id == user.id
    elif token_hash := guest_hash(request):
        owner = Cart.guest_token_hash == token_hash
    else:
        return None
    return await session.scalar(select(Cart).where(owner))


async def get_or_create_cart(
    request: Request,
    response: Response,
    session: AsyncSession,
    user: User | None,
    settings: Settings,
) -> Cart:
    """Only for adding: reading or emptying a cart must not store one."""
    cart = await find_cart(request, session, user)
    if cart is not None:
        return cart
    token = "" if user else guest_token(request)
    cart = Cart(user_id=user.id) if user else Cart(guest_token_hash=digest_token(token))
    user_id = user.id if user else None
    try:
        session.add(cart)
        await session.commit()
        await session.refresh(cart)
    except IntegrityError:
        # Another request from the same shopper created the cart first.
        await session.rollback()
        owner = Cart.user_id == user_id if user_id else Cart.guest_token_hash == digest_token(token)
        cart = await session.scalar(select(Cart).where(owner))
        if cart is None:
            raise
    if user_id is None:
        set_guest_cookie(response, token, settings)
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


def cart_payload(cart: Cart | None, items: list[CartItem]) -> CartOut:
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
    return CartOut(
        id=cart.id if cart else None, items=rows, subtotal_minor=subtotal, currency=currency
    )


@router.get("/cart", response_model=CartOut)
async def read_cart(
    request: Request,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
) -> CartOut:
    cart = await find_cart(request, session, user)
    return cart_payload(cart, await get_cart_items(session, cart.id) if cart else [])


@router.delete("/cart", response_model=CartOut)
async def empty_cart(
    request: Request,
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
) -> CartOut:
    cart = await find_cart(request, session, user)
    if cart:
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
    user: User | None = Depends(shopper),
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
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
) -> CartOut:
    cart = await find_cart(request, session, user)
    if cart is None:
        raise api_error(404, "cart_item_not_found", "Cart item not found.")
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
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
) -> CartOut:
    cart = await find_cart(request, session, user)
    if cart is None:
        return cart_payload(None, [])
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


async def placed_order(
    session: AsyncSession, key: str, request: Request, user_id: UUID | None
) -> Order | None:
    """The order an earlier try with this key placed, for the shopper who placed it.

    A guest usually proves it with the cookie. When the first answer was lost
    on the way, the browser never got one: then the key itself is the proof,
    if it is long enough that nobody could guess it.
    """
    order = await session.scalar(
        select(Order)
        .where(Order.idempotency_key == key)
        .options(selectinload(Order.items), selectinload(Order.payments))
    )
    if order is None:
        return None
    cookie = guest_hash(request)
    same_guest = order.guest_token_hash == cookie if cookie else len(key) >= 32
    if order.user_id != user_id or (user_id is None and not same_guest):
        raise api_error(409, "idempotency_conflict", "This checkout key was already used.")
    return order


async def replay(
    order: Order, request: Request, response: Response, session: AsyncSession, settings: Settings
) -> OrderOut:
    """Answer with an order that already exists."""
    if order.user_id is None and guest_hash(request) is None:
        token = guest_token(request)
        order.guest_token_hash = digest_token(token)
        await session.commit()
        set_guest_cookie(response, token, settings)
    return order_payload(order).model_copy(update={"already_placed": True})


@router.get("/checkout/attempt", response_model=OrderOut)
async def checkout_attempt(
    request: Request,
    response: Response,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=12, max_length=100),
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
    settings: Settings = Depends(get_settings),
) -> OrderOut:
    """Did a checkout whose answer never arrived go through? 404 when it did not."""
    order = await placed_order(session, idempotency_key, request, user.id if user else None)
    if order is None:
        raise api_error(404, "order_not_found", "No order was placed.")
    return await replay(order, request, response, session, settings)


@router.post("/checkout", response_model=OrderOut, status_code=201)
async def checkout(
    payload: CheckoutIn,
    request: Request,
    response: Response,
    background: BackgroundTasks,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=12, max_length=100),
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
    settings: Settings = Depends(get_settings),
    mailer: EmailProvider = Depends(get_email_provider),
) -> OrderOut:
    owner_id = user.id if user else None
    existing = await placed_order(session, idempotency_key, request, owner_id)
    if existing:
        return await replay(existing, request, response, session, settings)
    # Every guest order is tied to a token, so its page opens again later.
    token = None if user else guest_token(request)
    await session.rollback()
    try:
        async with session.begin():
            # Everything that locks stock locks it by id, whatever order the
            # cart lists it in: two orders that each wait for the other's piece
            # would never finish. Only the stock rows; a lock on the product
            # would make every size of it wait.
            stock = (
                await session.execute(
                    select(ProductVariant, Product)
                    .join(Product)
                    .where(
                        Product.status.in_(["active", "sample"]),
                        or_(
                            *(
                                and_(
                                    product_filter(line.product_id),
                                    ProductVariant.size == line.size,
                                    ProductVariant.color == line.color,
                                )
                                for line in payload.lines
                            )
                        ),
                    )
                    .order_by(ProductVariant.id)
                    .with_for_update(of=ProductVariant)
                )
            ).all()
            variants: list[tuple[ProductVariant, Product, int]] = []
            for line in payload.lines:
                found = next(
                    (
                        row
                        for row in stock
                        if product_filter(line.product_id, row.Product)
                        and (row.ProductVariant.size, row.ProductVariant.color)
                        == (line.size, line.color)
                    ),
                    None,
                )
                if found is None:
                    raise api_error(
                        409,
                        "variant_unavailable",
                        "A selected product variant is no longer available.",
                    )
                variant, product = found
                if variant.stock_quantity < line.quantity:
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
            total = subtotal + delivery
            if payload.expected_total_minor not in (None, total):
                raise HTTPException(
                    409,
                    detail={
                        "code": "price_changed",
                        "message": "The price changed while you were checking out.",
                        "subtotal_minor": subtotal,
                        "delivery_minor": delivery,
                        "total_minor": total,
                        "currency": currency,
                    },
                )
            order = Order(
                user_id=owner_id,
                guest_token_hash=digest_token(token) if token else None,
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
                total_minor=total,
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
            cart_id = await session.scalar(
                select(Cart.id).where(
                    Cart.guest_token_hash == digest_token(token)
                    if token
                    else Cart.user_id == owner_id
                )
            )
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
            emails = queue_order_emails(session, order, settings, placed=True)
            await session.flush()
    except (IntegrityError, HTTPException):
        # A double tap: the other request may have won while this one waited
        # (and may even have taken the last piece). Then this is its order.
        await session.rollback()
        existing = await placed_order(session, idempotency_key, request, owner_id)
        if existing is None:
            raise
        return await replay(existing, request, response, session, settings)
    await invalidate_catalog(request)
    if token:
        set_guest_cookie(response, token, settings)
    await session.refresh(order, attribute_names=["items", "payments"])
    # After the customer has their answer: send the emails, tell the crew, hand
    # to the courier.
    background.add_task(outbox.deliver, request.app, emails, mailer, settings)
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


def belongs_to(user: User, request: Request):
    """Orders this customer may see: their own, and guest orders that are theirs.

    An email address alone proves nothing (anyone can register with it), so a
    guest order counts only when the account's address is confirmed or the
    order was placed in this same browser.
    """
    same_email = and_(Order.user_id.is_(None), func.lower(Order.email) == user.email.lower())
    if not user.email_verified:
        same_email = and_(
            same_email,
            Order.guest_token_hash.is_not(None),
            Order.guest_token_hash == guest_hash(request),
        )
    return or_(Order.user_id == user.id, same_email)


@router.get("/orders", response_model=list[OrderOut])
async def list_orders(
    request: Request,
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
            .where(belongs_to(user, request))
            .options(selectinload(Order.items), selectinload(Order.payments))
            .order_by(Order.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()
    return [order_payload(order) for order in rows]


@router.post("/orders/find", response_model=OrderFoundOut)
async def find_order(
    payload: OrderFindIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
) -> OrderFoundOut:
    """Find an order by its short reference and the phone it was placed with.

    One answer for every miss, so it never says which half was wrong.
    """
    await limit_form(request, redis, settings, "order-find")
    missing = api_error(
        404, "order_not_found", "We couldn't find an order with that reference and phone number."
    )
    given = re.sub(r"[^0-9a-f]", "", payload.reference.lower())
    if len(given) not in (8, 32):
        raise missing
    try:
        phone = egypt.national_phone(payload.phone)
    except ValueError:
        raise missing from None
    # The reference is the start of the id, so it is a range of ids.
    orders = await session.scalars(
        select(Order)
        .where(Order.id.between(UUID(given.ljust(32, "0")), UUID(given.ljust(32, "f"))))
        .limit(20)
    )
    for order in orders:
        try:
            matches = egypt.national_phone(order.phone or "") == phone
        except ValueError:
            continue
        if matches and reference(order) == given[:8].upper():
            return OrderFoundOut(id=order.id, key=link_key(settings, "order", str(order.id)))
    raise missing


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: UUID,
    request: Request,
    key: str = Header(default="", alias="X-Order-Key", max_length=64),
    session: AsyncSession = Depends(get_session),
    user: User | None = Depends(shopper),
    settings: Settings = Depends(get_settings),
) -> OrderOut:
    # Open to the account it belongs to, to the browser that placed it (signed
    # in since or not), and to whoever holds the link from the order's email.
    allowed = [and_(Order.user_id.is_(None), Order.guest_token_hash == guest_hash(request))]
    if guest_hash(request) is None:
        allowed = []
    if user:
        allowed.append(belongs_to(user, request))
    if key and valid_link_key(settings, "order", str(order_id), key):
        allowed.append(Order.id == order_id)
    order = None
    if allowed:
        order = await session.scalar(
            select(Order)
            .where(Order.id == order_id, or_(*allowed))
            .options(selectinload(Order.items), selectinload(Order.payments))
        )
    if order is None:
        raise api_error(404, "order_not_found", "Order not found.")
    return order_payload(order)


@router.post("/newsletter", status_code=202)
async def newsletter(
    payload: NewsletterIn,
    request: Request,
    background: BackgroundTasks,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
    mailer: EmailProvider = Depends(get_email_provider),
) -> dict[str, bool]:
    await limit_form(request, redis, settings, "newsletter")
    email = payload.email.lower()
    known = await session.scalar(
        select(NewsletterSubscription.id).where(NewsletterSubscription.email == email)
    )
    if known is not None:
        # Same answer, but one welcome per address.
        return {"accepted": True}
    subscription = NewsletterSubscription(email=email)
    session.add(subscription)
    try:
        await session.flush()
        token = f"{subscription.id.hex}.{link_key(settings, 'newsletter', subscription.id.hex)}"
        welcome = outbox.queue(
            session,
            "newsletter_subscription",
            email,
            EmailMessage(
                subject="Welcome to CREW",
                text=(
                    "Thanks for signing up. You'll hear about drops first.\n\n— CREW\n\n"
                    "Don't want these emails? Unsubscribe: "
                    f"{settings.post_login_origin}/unsubscribe#{token}\n"
                ),
            ),
        )
        await session.commit()
    except IntegrityError:
        # Joined twice at once: the other request sends the welcome.
        await session.rollback()
        return {"accepted": True}
    background.add_task(outbox.deliver, request.app, [welcome], mailer, settings)
    return {"accepted": True}


@router.post("/newsletter/unsubscribe", status_code=204)
async def unsubscribe(
    payload: UnsubscribeIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
) -> None:
    await limit_form(request, redis, settings, "unsubscribe", limit=20)
    value, _, key = payload.token.partition(".")
    if not valid_link_key(settings, "newsletter", value, key):
        raise api_error(404, "link_not_valid", "This unsubscribe link doesn't work.")
    # Already gone is fine: the link did what it says.
    await session.execute(
        delete(NewsletterSubscription).where(NewsletterSubscription.id == UUID(value))
    )
    await session.commit()


@router.post("/contact", status_code=202)
async def contact(
    payload: ContactIn,
    request: Request,
    background: BackgroundTasks,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
    mailer: EmailProvider = Depends(get_email_provider),
) -> dict[str, bool]:
    await limit_form(request, redis, settings, "contact")
    session.add(
        ContactMessage(
            name=payload.name,
            email=payload.email.lower(),
            topic=payload.topic,
            message=payload.message,
        )
    )
    emails = [
        outbox.queue(
            session,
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
    ]
    if settings.owner_email:
        emails.append(
            outbox.queue(
                session,
                "contact_message",
                settings.owner_email,
                EmailMessage(
                    # A header can't hold a line break; the topic is free text.
                    subject=" ".join(f"Contact: {payload.topic}".split()),
                    text=(
                        f"Name: {payload.name}\n"
                        f"Email: {payload.email}\n"
                        f"Topic: {payload.topic}\n\n"
                        f"{payload.message}"
                    ),
                ),
            )
        )
    await session.commit()
    background.add_task(outbox.deliver, request.app, emails, mailer, settings)
    return {"accepted": True}
