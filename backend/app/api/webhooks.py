"""Incoming webhooks from partners. Bosta posts courier updates here."""

import hmac
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.errors import api_error
from app.db.session import get_session
from app.integrations import bosta, discord, outbox
from app.integrations.email import EmailProvider, get_email_provider
from app.integrations.order_email import queue_order_emails
from app.models import Order

logger = logging.getLogger("crewww.webhooks")
router = APIRouter(prefix="/webhooks", tags=["webhooks"])


class BostaUpdate(BaseModel):
    model_config = ConfigDict(extra="allow", populate_by_name=True)
    # Bosta sends this as a number, and creates it as text.
    trackingNumber: str | int
    state: str | int | None = None
    type: str | None = None


@router.post("/bosta", status_code=204)
async def bosta_update(
    payload: BostaUpdate,
    request: Request,
    background: BackgroundTasks,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    mailer: EmailProvider = Depends(get_email_provider),
) -> None:
    secret = (
        settings.bosta_webhook_secret.get_secret_value() if settings.bosta_webhook_secret else ""
    )
    given = request.headers.get("authorization", "")
    if not secret or not hmac.compare_digest(given.encode(), secret.encode()):
        raise api_error(401, "invalid_webhook", "Unknown sender.")
    order = await session.scalar(
        select(Order).where(Order.courier_tracking == str(payload.trackingNumber))
    )
    if order is None:
        # Not ours, or created by hand in Bosta: acknowledge and move on.
        return
    state = str(payload.state if payload.state is not None else "")[:64]
    if state == order.courier_state:
        # Bosta retries deliveries it isn't sure arrived: a repeat changes
        # nothing and sends nothing.
        return
    order.courier_state = state
    target = bosta.next_status(order.status, state, payload.type or "")
    if target:
        order.status = target
    emails = queue_order_emails(session, order, settings) if target else []
    await session.commit()
    if target:
        background.add_task(outbox.deliver, request.app, emails, mailer, settings)
    else:
        discord.notify(
            settings,
            "Courier update",
            [
                f"Order `{str(order.id)[:8]}` is now `{state}` at Bosta "
                f"(status stays {order.status})."
            ],
        )
