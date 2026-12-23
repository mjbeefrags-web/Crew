"""Where uploaded product photos live.

* ``LocalStorage`` (the default) writes to UPLOAD_DIR. Right for a laptop or a
  server with a disk. On Railway without a volume the files are gone after the
  next deploy, so production warns about it.
* ``BucketStorage`` keeps them in any S3-compatible bucket (Cloudflare R2, a
  Railway bucket, AWS). The bucket stays private: the API reads the file and
  serves it at the same ``/api/uploads/<name>`` address either way.

Requests are signed with AWS Signature Version 4, tested against the worked
examples in Amazon's documentation (tests/test_storage.py).
"""

import hashlib
import hmac
import os
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx

from app.core.config import Settings


class StorageError(RuntimeError):
    """The bucket refused or could not be reached."""


def sign_v4(
    method: str,
    url: str,
    headers: dict[str, str],
    body: bytes,
    *,
    access_key: str,
    secret_key: str,
    region: str,
    now: datetime,
) -> dict[str, str]:
    """``headers`` plus the date, body hash and Authorization that S3 checks."""
    parts = urlsplit(url)
    stamp, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    digest = hashlib.sha256(body).hexdigest()
    signed = {name.lower(): value.strip() for name, value in headers.items()}
    signed |= {"host": parts.netloc, "x-amz-content-sha256": digest, "x-amz-date": stamp}
    names = ";".join(sorted(signed))
    canonical = "\n".join(
        [
            method,
            parts.path or "/",
            parts.query,
            *(f"{name}:{signed[name]}" for name in sorted(signed)),
            "",
            names,
            digest,
        ]
    )
    scope = f"{day}/{region}/s3/aws4_request"
    to_sign = "\n".join(
        ["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(canonical.encode()).hexdigest()]
    )
    key = f"AWS4{secret_key}".encode()
    for part in (day, region, "s3", "aws4_request"):
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, to_sign.encode(), hashlib.sha256).hexdigest()
    signed["authorization"] = (
        f"AWS4-HMAC-SHA256 Credential={access_key}/{scope},"
        f"SignedHeaders={names},Signature={signature}"
    )
    return signed


class LocalStorage:
    mode = "local"

    def __init__(self, directory: Path) -> None:
        self.directory = directory

    async def save(self, name: str, content: bytes, media_type: str) -> None:
        del media_type
        self.directory.mkdir(parents=True, exist_ok=True)
        (self.directory / name).write_bytes(content)

    async def read(self, name: str) -> bytes | None:
        path = self.directory / name
        return path.read_bytes() if path.is_file() else None


class BucketStorage:
    mode = "bucket"

    def __init__(
        self,
        *,
        endpoint: str,
        bucket: str,
        region: str,
        access_key: str,
        secret_key: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base = f"{endpoint.rstrip('/')}/{quote(bucket)}/uploads"
        self._region, self._access, self._secret = region, access_key, secret_key
        self._transport = transport

    async def _call(self, method: str, name: str, body: bytes, headers: dict[str, str]):
        url = f"{self._base}/{quote(name)}"
        signed = sign_v4(
            method,
            url,
            headers,
            body,
            access_key=self._access,
            secret_key=self._secret,
            region=self._region,
            now=datetime.now(UTC),
        )
        try:
            async with httpx.AsyncClient(timeout=20, transport=self._transport) as client:
                return await client.request(method, url, content=body, headers=signed)
        except httpx.HTTPError as exc:
            raise StorageError(type(exc).__name__) from exc

    async def save(self, name: str, content: bytes, media_type: str) -> None:
        response = await self._call("PUT", name, content, {"content-type": media_type})
        if response.status_code >= 300:
            raise StorageError(f"HTTP {response.status_code}")

    async def read(self, name: str) -> bytes | None:
        response = await self._call("GET", name, b"", {})
        if response.status_code == 404:
            return None
        if response.status_code >= 300:
            raise StorageError(f"HTTP {response.status_code}")
        return response.content


Storage = LocalStorage | BucketStorage


def upload_dir() -> Path:
    # A project-local directory by default; Docker sets UPLOAD_DIR=/app/uploads.
    return Path(os.getenv("UPLOAD_DIR", "uploads"))


def build_storage(settings: Settings) -> Storage:
    if settings.storage_bucket and settings.storage_secret_access_key:
        return BucketStorage(
            endpoint=settings.storage_endpoint,
            bucket=settings.storage_bucket,
            region=settings.storage_region,
            access_key=settings.storage_access_key_id,
            secret_key=settings.storage_secret_access_key.get_secret_value(),
        )
    return LocalStorage(upload_dir())
