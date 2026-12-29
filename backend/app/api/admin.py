import asyncio
import base64
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.advisor import advise, tool_manifest
from app.analytics.metrics import compute_metrics
from app.api.catalog import product_payload
from app.api.commerce import order_payload
from app.api.deps import admin_user, require_permission
from app.core.audit import record_audit, request_id_from
from app.core.cache import invalidate_catalog
from app.core.config import Settings, get_settings
from app.core.errors import api_error
from app.core.rbac import Permission, can_assign_role, is_owner, normalize_role
from app.db.session import get_session
from app.integrations import outbox
from app.integrations.email import EmailProvider, get_email_provider
from app.integrations.order_email import queue_order_emails
from app.integrations.storage import StorageError
from app.models import (
    ContactMessage,
    InventoryAdjustment,
    InventoryReservation,
    NewsletterSubscription,
    Order,
    Payment,
    Product,
    ProductVariant,
    User,
)
from app.schemas import (
    AdminAuditPageOut,
    AdminContactMessageOut,
    AdminContactPageOut,
    AdminCustomerPageOut,
    AdminNewsletterOut,
    AdminNewsletterPageOut,
    AdminOrderPageOut,
    AdminOrderStatusIn,
    AdminProductOut,
    AdminProductPageOut,
    AiAdviceOut,
    AiAdviseIn,
    ImageUploadIn,
    OrderOut,
    UserOut,
)

router = APIRouter(
    prefix="/api/v1/admin", tags=["administration"], dependencies=[Depends(admin_user)]
)

# "confirmed" is the status checkout writes; "pending_payment" is kept for
# rows created before that was the case. Both are valid sources and filters.
ORDER_STATUSES = {
    "pending_payment",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
}


def _order_filters(
    status: list[str] | None,
    email: str | None,
    from_date: date | None,
    to_date: date | None,
    phone: str | None = None,
) -> list[object]:
    """Server-side order filters shared by the list and its count query."""
    conditions: list[object] = []
    if status:
        wanted = {value.strip().lower() for value in status if value.strip()}
        unknown = wanted - ORDER_STATUSES
        if unknown:
            raise api_error(
                422,
                "invalid_order_status",
                f"Unknown order status filter: {', '.join(sorted(unknown))}.",
            )
        if wanted:
            conditions.append(Order.status.in_(wanted))
    if email and email.strip():
        conditions.append(func.lower(Order.email).contains(email.strip().lower(), autoescape=True))
    if phone and phone.strip():
        conditions.append(Order.phone.contains(phone.strip(), autoescape=True))
    if from_date and to_date and from_date > to_date:
        raise api_error(422, "invalid_date_range", "from_date must be on or before to_date.")
    if from_date:
        conditions.append(Order.created_at >= datetime.combine(from_date, time.min, tzinfo=UTC))
    if to_date:
        conditions.append(
            Order.created_at < datetime.combine(to_date + timedelta(days=1), time.min, tzinfo=UTC)
        )
    return conditions


@router.get("/metrics")
async def admin_metrics(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.ANALYTICS_VIEW)),
    days: int = Query(default=30, ge=7, le=365),
    cogs_ratio: float = Query(default=0.45, ge=0, le=1),
) -> dict[str, object]:
    """Server-computed commercial metrics with formulas and assumptions."""
    return await compute_metrics(session, days=days, cogs_ratio=cogs_ratio)


@router.post("/uploads")
async def upload_image(
    payload: ImageUploadIn,
    request: Request,
    session: AsyncSession = Depends(get_session),
    actor: User = Depends(require_permission(Permission.PRODUCTS_UPDATE)),
) -> dict[str, str]:
    """Store an admin-supplied product image and return its public URL."""
    allowed = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }
    suffix = Path(payload.filename).suffix.lower()
    if suffix not in allowed:
        raise api_error(415, "unsupported_image", "Use JPG, PNG or WebP images.")
    try:
        content = base64.b64decode(payload.data, validate=True)
    except Exception as exc:
        raise api_error(422, "invalid_image", "Invalid base64 image.") from exc
    if not content or len(content) > 5_000_000:
        raise api_error(413, "image_too_large", "Images must be under 5 MB.")
    name = f"{uuid4().hex}{suffix}"
    try:
        await request.app.state.storage.save(name, content, allowed[suffix])
    except StorageError as exc:
        raise api_error(
            503, "upload_failed", "The photo could not be saved. Try again in a minute."
        ) from exc
    await record_audit(
        session,
        actor=actor,
        action="upload.create",
        resource="upload",
        resource_id=name,
        request_id=request_id_from(request.headers.get("x-request-id")),
        metadata={"suffix": suffix, "bytes": len(content)},
    )
    await session.commit()
    return {"url": f"/api/uploads/{name}", "filename": name}


@router.get("/ai/tools")
async def ai_tools(
    _: User = Depends(require_permission(Permission.ANALYTICS_VIEW)),
) -> dict[str, object]:
    return {"tools": tool_manifest()}


@router.post("/ai/advise", response_model=AiAdviceOut)
async def ai_advise(
    payload: AiAdviseIn,
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_permission(Permission.ANALYTICS_VIEW)),
) -> AiAdviceOut:
    if payload.api_url:
        url = payload.api_url.strip()
        local = url.startswith(("http://localhost", "http://127.0.0.1"))
        if not url.startswith("https://") and not (local and settings.app_env == "local"):
            raise api_error(422, "invalid_ai_url", "Use an https:// model address.")
        settings = settings.model_copy(
            update={
                "ai_provider": "openai",
                "ai_api_url": url,
                "ai_api_key": payload.api_key,
                "ai_model": payload.model or settings.ai_model,
            }
        )
    result = await asyncio.to_thread(
        advise, settings, {"question": payload.question, "signals": payload.signals}
    )
    return AiAdviceOut.model_validate(result)


@router.get("/products", response_model=AdminProductPageOut)
async def admin_products(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.PRODUCTS_VIEW)),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=200, ge=1, le=500),
) -> AdminProductPageOut:
    total = int(await session.scalar(select(func.count()).select_from(Product)) or 0)
    rows = (
        await session.scalars(
            select(Product)
            .options(
                selectinload(Product.variants),
                selectinload(Product.collection),
                selectinload(Product.category_ref),
                selectinload(Product.images),
            )
            .order_by(Product.name)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()

    def as_admin_product(product: Product) -> AdminProductOut:
        payload = product_payload(product).model_dump()
        # product_payload already serialises variants; AdminProductOut expects
        # the simplified admin variant shape instead.
        payload.pop("variants", None)
        return AdminProductOut(
            **payload,
            variants=[
                {
                    "id": variant.id,
                    "sku": variant.sku,
                    "size": variant.size,
                    "color": variant.color,
                    "price_minor": variant.price_minor,
                    "stock_quantity": variant.stock_quantity,
                }
                for variant in product.variants
            ],
        )

    return AdminProductPageOut(
        items=[as_admin_product(product) for product in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/customers", response_model=AdminCustomerPageOut)
async def admin_customers(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.CUSTOMERS_VIEW)),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=200, ge=1, le=500),
) -> AdminCustomerPageOut:
    total = int(await session.scalar(select(func.count()).select_from(User)) or 0)
    users = (
        await session.scalars(
            select(User)
            .order_by(User.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return AdminCustomerPageOut(
        items=[UserOut.model_validate(user) for user in users],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.patch("/customers/{user_id}/status", response_model=UserOut)
async def update_customer(
    user_id: UUID,
    active: bool,
    request: Request,
    session: AsyncSession = Depends(get_session),
    actor: User = Depends(require_permission(Permission.CUSTOMERS_ACCOUNT_STATUS)),
) -> UserOut:
    user = await session.get(User, user_id)
    if user is None:
        raise api_error(404, "customer_not_found", "Customer not found.")
    if user.id == actor.id and not active:
        raise api_error(
            409, "cannot_disable_self", "Administrators cannot disable their own account."
        )
    if not active and normalize_role(user.role) == "owner":
        if not is_owner(actor.role):
            raise api_error(403, "owner_protected", "Only an Owner can disable an Owner.")
        if await _is_last_owner(session, user.id):
            raise api_error(409, "last_owner_protected", "Cannot disable the final Owner account.")
    before = user.is_active
    user.is_active = active
    await record_audit(
        session,
        actor=actor,
        action="customer.account_status",
        resource="user",
        resource_id=str(user.id),
        request_id=request_id_from(request.headers.get("x-request-id")),
        metadata={"is_active_before": before, "is_active_after": active},
    )
    await session.commit()
    return UserOut.model_validate(user)


@router.get("/orders", response_model=AdminOrderPageOut)
async def admin_orders(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.ORDERS_VIEW)),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=200, ge=1, le=500),
    status: list[str] | None = Query(default=None, description="Repeatable order status filter"),
    email: str | None = Query(default=None, max_length=320, description="Partial customer email"),
    phone: str | None = Query(default=None, max_length=32, description="Partial customer phone"),
    from_date: date | None = Query(default=None, description="Inclusive UTC start date"),
    to_date: date | None = Query(default=None, description="Inclusive UTC end date"),
) -> AdminOrderPageOut:
    conditions = _order_filters(status, email, from_date, to_date, phone)
    total = int(
        await session.scalar(select(func.count()).select_from(Order).where(*conditions)) or 0
    )
    orders = (
        await session.scalars(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.payments))
            .where(*conditions)
            .order_by(Order.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return AdminOrderPageOut(
        items=[order_payload(order) for order in orders],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/orders/{order_id}", response_model=OrderOut)
async def admin_order_detail(
    order_id: UUID,
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.ORDERS_VIEW)),
) -> OrderOut:
    order = await session.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items), selectinload(Order.payments))
    )
    if order is None:
        raise api_error(404, "order_not_found", "Order not found.")
    return order_payload(order)


@router.patch("/orders/{order_id}/status", response_model=OrderOut)
async def update_order_status(
    order_id: UUID,
    payload: AdminOrderStatusIn,
    request: Request,
    background: BackgroundTasks,
    session: AsyncSession = Depends(get_session),
    actor: User = Depends(require_permission(Permission.ORDERS_UPDATE)),
    settings: Settings = Depends(get_settings),
    mailer: EmailProvider = Depends(get_email_provider),
) -> OrderOut:
    # Locked: of two people cancelling at once, the second must see it is done,
    # or the stock comes back twice.
    order = await session.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .with_for_update()
    )
    if order is None:
        raise api_error(404, "order_not_found", "Order not found.")
    allowed = {
        # Cancellation is permitted before fulfilment starts; both
        # pre-fulfilment states release stock and clear the COD payment.
        "pending_payment": {"processing", "cancelled"},
        # Checkout writes "confirmed"; it must be able to enter fulfilment or
        # be cancelled. Without this key every real order is a dead end.
        "confirmed": {"processing", "cancelled"},
        "processing": {"shipped", "cancelled"},
        "shipped": {"delivered"},
    }
    if payload.status == "cancelled":
        from app.core.rbac import has_permission as _has

        if not _has(actor.role, Permission.ORDERS_CANCEL):
            raise api_error(403, "permission_denied", "Cancellation permission required.")
    if payload.status not in allowed.get(order.status, set()):
        raise api_error(
            409, "invalid_order_transition", "This order status transition is not allowed."
        )
    if payload.status == "cancelled":
        # By id, as checkout does, so the two never wait for each other.
        stock = {
            variant.id: variant
            for variant in await session.scalars(
                select(ProductVariant)
                .where(ProductVariant.id.in_([item.variant_id for item in order.items]))
                .order_by(ProductVariant.id)
                .with_for_update()
            )
        }
        for item in order.items:
            variant = stock.get(item.variant_id)
            if variant is not None:
                variant.stock_quantity += item.quantity
                session.add(
                    InventoryAdjustment(
                        variant_id=variant.id,
                        delta=item.quantity,
                        reason=f"Cancelled order {order.id} stock release",
                        actor_user_id=actor.id,
                    )
                )
        reservations = (
            await session.scalars(
                select(InventoryReservation).where(
                    InventoryReservation.order_id == order.id,
                    InventoryReservation.status == "committed",
                )
            )
        ).all()
        for reservation in reservations:
            reservation.status = "released"
        for payment in order.payments:
            _apply_cancellation_to_payment(payment)
    before_status = order.status
    order.status = payload.status
    await record_audit(
        session,
        actor=actor,
        action="order.status",
        resource="order",
        resource_id=str(order.id),
        request_id=request_id_from(request.headers.get("x-request-id")),
        metadata={"status_before": before_status, "status_after": payload.status},
    )
    # The customer hears about each step (once the change is saved).
    emails = queue_order_emails(session, order, settings)
    await session.commit()
    if payload.status == "cancelled":
        await invalidate_catalog(request)
    background.add_task(outbox.deliver, request.app, emails, mailer, settings)
    return order_payload(order)


@router.patch("/orders/{order_id}/payment/collected", response_model=OrderOut)
async def mark_payment_collected(
    order_id: UUID,
    request: Request,
    session: AsyncSession = Depends(get_session),
    actor: User = Depends(require_permission(Permission.ORDERS_UPDATE)),
) -> OrderOut:
    """Cash-on-delivery reconciliation: record that the cash was collected.

    Idempotent. Only a still-``pending`` COD (``provider="cash"``) payment can
    move to ``collected``; order status is unaffected. No money is moved here;
    this records what already happened in the real world.
    """
    order = await session.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items), selectinload(Order.payments))
    )
    if order is None:
        raise api_error(404, "order_not_found", "Order not found.")
    if not order.payments:
        raise api_error(409, "no_payment", "Order has no payment.")
    payment = order.payments[0]
    if payment.provider != "cash":
        raise api_error(
            409, "not_cash_on_delivery", "Only cash-on-delivery payments can be marked collected."
        )
    if payment.status == "collected":
        return order_payload(order)  # already recorded; idempotent
    if payment.status != "pending":
        raise api_error(
            409, "invalid_payment_transition", "Only a pending payment can be marked collected."
        )
    payment.status = "collected"
    await record_audit(
        session,
        actor=actor,
        action="payment.collected",
        resource="payment",
        resource_id=str(payment.id),
        request_id=request_id_from(request.headers.get("x-request-id")),
        metadata={"order_id": str(order.id), "amount_minor": payment.amount_minor},
    )
    await session.commit()
    await session.refresh(order, attribute_names=["items", "payments"])
    return order_payload(order)


def _apply_cancellation_to_payment(payment: Payment) -> None:
    """Honest COD accounting when an order is cancelled.

    Cash on delivery means nothing has been charged before delivery, so a
    still-``pending`` payment ends as ``no_charge`` rather than a false
    refund. If money was already collected, flag it for a refund instead of
    silently claiming one happened. No real provider is connected.
    """
    if payment.status == "pending":
        payment.status = "no_charge"
    elif payment.status != "no_charge":
        payment.status = "refunded_mock"


async def _is_last_owner(session: AsyncSession, user_id: UUID) -> bool:
    """True if `user_id` is the only remaining active Owner."""
    owners = (
        await session.scalars(
            select(User).where(User.role == "owner", User.is_active.is_(True)).with_for_update()
        )
    ).all()
    return len(owners) == 1 and owners[0].id == user_id


@router.patch("/customers/{user_id}/role", response_model=UserOut)
async def update_customer_role(
    user_id: UUID,
    request: Request,
    role: str,
    session: AsyncSession = Depends(get_session),
    actor: User = Depends(require_permission(Permission.ROLES_MANAGE)),
) -> UserOut:
    """Change a user's role. Backend-enforced; no privilege escalation."""
    user = await session.get(User, user_id)
    if user is None:
        raise api_error(404, "customer_not_found", "Customer not found.")
    target_role = normalize_role(role)
    # Cannot grant a role whose permissions exceed your own / one you lack.
    if not can_assign_role(actor.role, target_role, user.role):
        raise api_error(
            403,
            "role_assignment_forbidden",
            "You cannot grant a role with permissions you do not possess.",
        )
    # Protect the final Owner from demotion.
    if (
        normalize_role(user.role) == "owner"
        and target_role != "owner"
        and await _is_last_owner(session, user.id)
    ):
        raise api_error(409, "last_owner_protected", "Cannot demote the final Owner account.")
    # Cannot self-escalate to Owner.
    if user.id == actor.id and target_role == "owner" and normalize_role(actor.role) != "owner":
        raise api_error(403, "no_self_escalation", "Cannot grant yourself Owner.")
    before_role = user.role
    user.role = target_role
    await record_audit(
        session,
        actor=actor,
        action="role.assign",
        resource="user",
        resource_id=str(user.id),
        request_id=request_id_from(request.headers.get("x-request-id")),
        metadata={"role_before": before_role, "role_after": target_role},
    )
    await session.commit()
    return UserOut.model_validate(user)


@router.get("/audit", response_model=AdminAuditPageOut)
async def admin_audit_log(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.AUDIT_VIEW)),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=500),
) -> AdminAuditPageOut:
    """Append-only audit log; read-only. No secrets."""
    from app.models import AdminAuditLog

    total = int(await session.scalar(select(func.count()).select_from(AdminAuditLog)) or 0)
    rows = (
        await session.scalars(
            select(AdminAuditLog)
            .order_by(AdminAuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return AdminAuditPageOut(
        total=total,
        page=page,
        page_size=page_size,
        items=[
            {
                "id": r.id,
                "actor_user_id": r.actor_user_id,
                "actor_role": r.actor_role,
                "action": r.action,
                "resource": r.resource,
                "resource_id": r.resource_id,
                "outcome": r.outcome,
                "request_id": r.request_id,
                "metadata": r.context,
                "created_at": r.created_at,
            }
            for r in rows
        ],
    )


@router.get("/messages", response_model=AdminContactPageOut)
async def admin_list_messages(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.CUSTOMERS_VIEW)),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
) -> AdminContactPageOut:
    """List contact form messages, newest first."""
    total = int(await session.scalar(select(func.count()).select_from(ContactMessage)) or 0)
    rows = (
        await session.scalars(
            select(ContactMessage)
            .order_by(ContactMessage.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return AdminContactPageOut(
        total=total,
        page=page,
        page_size=page_size,
        items=[
            AdminContactMessageOut(
                id=r.id,
                name=r.name,
                email=r.email,
                topic=r.topic,
                message=r.message,
                created_at=r.created_at,
            )
            for r in rows
        ],
    )


@router.get("/newsletter", response_model=AdminNewsletterPageOut)
async def admin_list_newsletter(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(Permission.CUSTOMERS_VIEW)),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
) -> AdminNewsletterPageOut:
    """List newsletter subscriptions, newest first."""
    total = int(await session.scalar(select(func.count()).select_from(NewsletterSubscription)) or 0)
    rows = (
        await session.scalars(
            select(NewsletterSubscription)
            .order_by(NewsletterSubscription.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return AdminNewsletterPageOut(
        total=total,
        page=page,
        page_size=page_size,
        items=[
            AdminNewsletterOut(
                id=r.id,
                email=r.email,
                created_at=r.created_at,
            )
            for r in rows
        ],
    )
