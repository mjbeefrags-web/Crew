import asyncio
import base64
import hashlib
import hmac
import secrets
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
from pwdlib import PasswordHash

from app.core.config import Settings
from app.core.errors import api_error

password_hash = PasswordHash.recommended()

# Checking a password is slow and uses about 64 MB on purpose. On the event
# loop, a few sign-ins at once stopped the whole shop. One thread per process
# keeps the shop answering, and keeps the memory to one check at a time.
_password_thread = ThreadPoolExecutor(max_workers=1, thread_name_prefix="passwords")
# More than this many waiting is over ten seconds: better to say so.
MAX_WAITING_PASSWORDS = 30
_waiting = 0


async def _in_password_thread[T](work: Callable[..., T], *args: str) -> T:
    global _waiting
    if _waiting >= MAX_WAITING_PASSWORDS:
        raise api_error(
            503, "sign_in_busy", "A lot of people are signing in right now. Try again in a minute."
        )
    _waiting += 1
    try:
        return await asyncio.get_running_loop().run_in_executor(_password_thread, work, *args)
    finally:
        _waiting -= 1


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, encoded_hash: str) -> bool:
    return password_hash.verify(password, encoded_hash)


async def hash_password_async(password: str) -> str:
    return await _in_password_thread(hash_password, password)


async def verify_password_async(password: str, encoded_hash: str) -> bool:
    return await _in_password_thread(verify_password, password, encoded_hash)


def create_access_token(user_id: UUID, role: str, settings: Settings) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "jti": str(uuid4()),
        "role": role,
        "iss": settings.jwt_issuer,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
        "type": "access",
    }
    return jwt.encode(payload, settings.jwt_secret.get_secret_value(), algorithm="HS256")


def decode_access_token(token: str, settings: Settings) -> dict[str, object]:
    return jwt.decode(
        token,
        settings.jwt_secret.get_secret_value(),
        algorithms=["HS256"],
        issuer=settings.jwt_issuer,
    )


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def digest_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def link_key(settings: Settings, purpose: str, value: str) -> str:
    """An unguessable code for one emailed link, derived from the server's secret.

    Nothing is stored: the same order always gives the same code, and changing
    JWT_SECRET cancels every code ever sent. ``purpose`` keeps a code for one
    kind of link from opening another.
    """
    digest = hmac.new(
        settings.jwt_secret.get_secret_value().encode(),
        f"link:{purpose}:{value}".encode(),
        hashlib.sha256,
    ).digest()
    return base64.urlsafe_b64encode(digest)[:32].decode()


def valid_link_key(settings: Settings, purpose: str, value: str, key: str) -> bool:
    return hmac.compare_digest(link_key(settings, purpose, value).encode(), key.encode())
