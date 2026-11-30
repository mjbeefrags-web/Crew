"""Append-only administrative audit logging (WS1-M2).

Secrets are never recorded. Contextual metadata is shallow and scrubbed.
"""

from __future__ import annotations

import secrets
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminAuditLog, User

# Keys that must never appear in audit metadata.
_SENSITIVE_KEYS = {
    "password",
    "password_hash",
    "new_password",
    "token",
    "access_token",
    "refresh_token",
    "jwt",
    "secret",
    "api_key",
    "authorization",
    "cookie",
    "payment",
    "payment_credentials",
    "card",
    "card_number",
    "cvv",
    "pan",
    "ssn",
    "email",  # keep PII minimal; target ids are enough
}

MAX_METADATA_KEYS = 32


def request_id_from(header: str | None) -> str:
    """Reuse a safe inbound correlation id or generate one."""
    if header and len(header) <= 120 and header.replace("-", "").replace("_", "").isalnum():
        return header
    return secrets.token_hex(16)


def _scrub(value: Any, depth: int = 0) -> Any:
    if depth > 3:
        return "…"
    if isinstance(value, dict):
        out: dict[str, Any] = {}
        for k, v in list(value.items())[:MAX_METADATA_KEYS]:
            key = str(k)
            if key.lower() in _SENSITIVE_KEYS or key.lower().endswith("_secret"):
                out[key] = "[redacted]"
            else:
                out[key] = _scrub(v, depth + 1)
        return out
    if isinstance(value, (list, tuple)):
        return [_scrub(v, depth + 1) for v in value[:50]]
    if isinstance(value, (str, int, float, bool)) or value is None:
        s = value if not isinstance(value, str) else value[:500]
        return s
    return str(value)[:500]


async def record_audit(
    session: AsyncSession,
    *,
    actor: User | None,
    action: str,
    resource: str = "",
    resource_id: str | UUID | None = "",
    outcome: str = "success",
    request_id: str = "",
    metadata: dict[str, Any] | None = None,
) -> AdminAuditLog:
    """Append one audit record. Never logs secrets. Caller commits."""
    entry = AdminAuditLog(
        actor_user_id=actor.id if actor else None,
        actor_role=(actor.role if actor else "") or "",
        action=action[:120],
        resource=(resource or "")[:120],
        resource_id=("" if resource_id is None else str(resource_id))[:120],
        outcome=outcome[:20],
        request_id=(request_id or "")[:120],
        context=_scrub(metadata or {}),
    )
    session.add(entry)
    return entry
