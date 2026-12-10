"""Outgoing email.

Two providers share one interface:

* ``ConsoleEmailProvider`` (EMAIL_MODE=console, the default) delivers nothing.
  It records the event and a masked recipient. In APP_ENV=local it also logs
  the action link of a message (a password reset link) so the flow can be
  tested without a mail account. It never logs links anywhere else.
* ``SmtpEmailProvider`` (EMAIL_MODE=smtp) sends real mail over SMTP with
  STARTTLS, for example through Gmail with an app password. It only sends
  events that carry a written message: password reset and the order steps
  (integrations/order_email.py). Events without one (newsletter, contact)
  are recorded but not mailed until their copy is written and approved.
"""

import asyncio
import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage as MimeMessage
from email.utils import formataddr, make_msgid

from fastapi import Depends

from app.core.config import Settings, get_settings

logger = logging.getLogger("crewww.email")


@dataclass(frozen=True)
class EmailMessage:
    subject: str
    text: str
    html: str | None = None
    # The one link the message exists to deliver, if any. Logged by the
    # console provider in local development only.
    action_url: str | None = None


def mask(recipient: str) -> str:
    at = recipient.find("@")
    return recipient[:1] + "***" + (recipient[at:] if at >= 0 else "")


class EmailDeliveryError(RuntimeError):
    """Raised when the mail server refuses or cannot be reached."""


class ConsoleEmailProvider:
    """Safe local sink; records the event type but does not send or log message contents."""

    def __init__(self, reveal_links: bool = False) -> None:
        self.reveal_links = reveal_links

    async def send(self, event: str, recipient: str, message: EmailMessage | None = None) -> None:
        logger.info("local_email_sink event=%s recipient=%s", event, mask(recipient))
        if self.reveal_links and message is not None and message.action_url:
            logger.info("local_email_sink event=%s link=%s", event, message.action_url)


class SmtpEmailProvider:
    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        sender: str,
        sender_name: str,
        timeout: float,
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self._password = password
        self.sender = sender
        self.sender_name = sender_name
        self.timeout = timeout

    async def send(self, event: str, recipient: str, message: EmailMessage | None = None) -> None:
        if message is None:
            logger.info("email_not_written event=%s recipient=%s", event, mask(recipient))
            return
        mime = MimeMessage()
        mime["From"] = formataddr((self.sender_name, self.sender))
        mime["To"] = recipient
        mime["Subject"] = message.subject
        mime["Message-ID"] = make_msgid(domain=self.sender.split("@")[-1] or None)
        mime.set_content(message.text)
        if message.html:
            mime.add_alternative(message.html, subtype="html")
        try:
            await asyncio.to_thread(self._deliver, mime)
        except (smtplib.SMTPException, OSError) as exc:
            logger.warning(
                "email_delivery_failed event=%s recipient=%s error=%s",
                event,
                mask(recipient),
                type(exc).__name__,
            )
            raise EmailDeliveryError(type(exc).__name__) from exc
        logger.info("email_sent event=%s recipient=%s", event, mask(recipient))

    def _deliver(self, mime: MimeMessage) -> None:
        context = ssl.create_default_context()
        if self.port == 465:
            with smtplib.SMTP_SSL(
                self.host, self.port, timeout=self.timeout, context=context
            ) as smtp:
                smtp.login(self.username, self._password)
                smtp.send_message(mime)
            return
        with smtplib.SMTP(self.host, self.port, timeout=self.timeout) as smtp:
            smtp.starttls(context=context)
            smtp.login(self.username, self._password)
            smtp.send_message(mime)


EmailProvider = ConsoleEmailProvider | SmtpEmailProvider


def build_email_provider(settings: Settings) -> EmailProvider:
    if settings.email_mode == "smtp":
        return SmtpEmailProvider(
            host=settings.smtp_host,
            port=settings.smtp_port,
            username=settings.smtp_username,
            password=settings.smtp_password.get_secret_value() if settings.smtp_password else "",
            sender=settings.email_sender,
            sender_name=settings.email_from_name,
            timeout=settings.smtp_timeout_seconds,
        )
    return ConsoleEmailProvider(reveal_links=settings.app_env == "local")


def get_email_provider(settings: Settings = Depends(get_settings)) -> EmailProvider:
    """FastAPI dependency; tests override it to capture messages."""
    return build_email_provider(settings)
