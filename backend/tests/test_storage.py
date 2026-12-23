"""Product photos: the bucket signature, saving, serving, and failure."""

from __future__ import annotations

import base64
from datetime import UTC, datetime

import httpx
import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.core.config import Settings
from app.integrations.storage import BucketStorage, LocalStorage, build_storage, sign_v4
from app.main import create_app
from tests.test_order_fulfilment import _admin_headers

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 32
UPLOAD = {"filename": "front.png", "data": base64.b64encode(PNG).decode()}
BUCKET = {
    "storage_endpoint": "https://account.example.test",
    "storage_bucket": "crew-photos",
    "storage_access_key_id": "key-id",
    "storage_secret_access_key": "secret",
}


# "Examples: Signature Calculations in AWS Signature Version 4", Amazon S3 API
# Reference: published inputs and answers, so this is not marking its own work.
@pytest.mark.parametrize(
    ("method", "url", "headers", "body", "signature"),
    [
        (
            "GET",
            "https://examplebucket.s3.amazonaws.com/test.txt",
            {"Range": "bytes=0-9"},
            b"",
            "f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
        ),
        (
            "PUT",
            "https://examplebucket.s3.amazonaws.com/test%24file.text",
            {
                "Date": "Fri, 24 May 2013 00:00:00 GMT",
                "x-amz-storage-class": "REDUCED_REDUNDANCY",
            },
            b"Welcome to Amazon S3.",
            "98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd",
        ),
    ],
)
def test_signature_matches_amazons_examples(method, url, headers, body, signature):
    signed = sign_v4(
        method,
        url,
        headers,
        body,
        access_key="AKIAIOSFODNN7EXAMPLE",
        secret_key="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        region="us-east-1",
        now=datetime(2013, 5, 24, tzinfo=UTC),
    )
    assert signed["authorization"].endswith(f"Signature={signature}")


class FakeBucket:
    """An S3 stand-in that keeps what it is given."""

    def __init__(self, status: int = 200) -> None:
        self.files: dict[str, tuple[bytes, str]] = {}
        self.status = status

    def __call__(self, request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"].startswith("AWS4-HMAC-SHA256 Credential=key-id/")
        if self.status != 200:
            return httpx.Response(self.status)
        path = request.url.path
        if request.method == "PUT":
            self.files[path] = (request.content, request.headers["content-type"])
            return httpx.Response(200)
        if path not in self.files:
            return httpx.Response(404)
        return httpx.Response(200, content=self.files[path][0])


def bucket_storage(bucket: FakeBucket) -> BucketStorage:
    return BucketStorage(
        endpoint=BUCKET["storage_endpoint"],
        bucket=BUCKET["storage_bucket"],
        region="auto",
        access_key="key-id",
        secret_key="secret",
        transport=httpx.MockTransport(bucket),
    )


async def test_an_upload_goes_to_the_bucket(client):
    bucket = FakeBucket()
    client._transport.app.state.storage = bucket_storage(bucket)
    saved = await client.post(
        "/api/v1/admin/uploads", json=UPLOAD, headers=await _admin_headers(client)
    )
    assert saved.status_code == 200, saved.text
    name = saved.json()["filename"]
    assert saved.json()["url"] == f"/api/uploads/{name}"
    assert bucket.files == {f"/crew-photos/uploads/{name}": (PNG, "image/png")}


async def test_a_bucket_that_is_down_says_so(client):
    client._transport.app.state.storage = bucket_storage(FakeBucket(status=503))
    failed = await client.post(
        "/api/v1/admin/uploads", json=UPLOAD, headers=await _admin_headers(client)
    )
    assert failed.status_code == 503
    assert failed.json()["detail"]["code"] == "upload_failed"


async def test_photos_are_served_from_the_bucket():
    settings = Settings(_env_file=None, database_url="sqlite+aiosqlite:///:memory:", **BUCKET)
    app = create_app(settings)
    assert isinstance(app.state.storage, BucketStorage)
    bucket = FakeBucket()
    app.state.storage = bucket_storage(bucket)
    name = f"{'a' * 32}.png"
    bucket.files[f"/crew-photos/uploads/{name}"] = (PNG, "image/png")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        photo = await client.get(f"/api/uploads/{name}")
        assert (photo.status_code, photo.content) == (200, PNG)
        assert photo.headers["content-type"] == "image/png"
        assert "immutable" in photo.headers["cache-control"]
        for wrong in (f"{'b' * 32}.png", "secret.env", "..%2Fbackup.sql", f"{'a' * 32}.html"):
            assert (await client.get(f"/api/uploads/{wrong}")).status_code == 404
        bucket.status = 500
        assert (await client.get(f"/api/uploads/{name}")).status_code == 502


def test_local_files_stay_the_default():
    settings = Settings(_env_file=None, database_url="sqlite+aiosqlite:///:memory:")
    assert isinstance(build_storage(settings), LocalStorage)


def test_half_a_bucket_setup_is_refused():
    with pytest.raises(ValidationError, match="STORAGE_BUCKET"):
        Settings(
            _env_file=None,
            database_url="sqlite+aiosqlite:///:memory:",
            storage_bucket="crew-photos",
        )
