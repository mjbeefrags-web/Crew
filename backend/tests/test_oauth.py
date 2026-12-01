"""Social sign-in: provider config, state safety and the OAuth routes."""

import pytest
from pydantic import SecretStr

from app.core.config import Settings, get_settings
from app.core.oauth import (
    OAuthError,
    authorize_url,
    build_identity,
    configured_providers,
    issue_exchange_code,
    issue_state,
    placeholder_email,
    redirect_uri,
    verify_exchange_code,
    verify_state,
)


def google_settings() -> Settings:
    return Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///:memory:",
        jwt_secret=SecretStr("test-secret-never-return-this-1234567890"),
        frontend_origins="http://test",
        google_oauth_client_id="test-client",
        google_oauth_client_secret=SecretStr("test-secret"),
        oauth_redirect_base="https://api.example.test",
    )


def test_provider_registry_only_lists_configured_keys() -> None:
    bare = Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///:memory:",
        jwt_secret=SecretStr("test-secret-never-return-this-1234567890"),
    )
    assert configured_providers(bare) == {}
    assert list(configured_providers(google_settings())) == ["google"]


def test_redirect_uri_and_authorize_url() -> None:
    settings = google_settings()
    callback = redirect_uri(settings, "google", "http://ignored.test")
    assert callback == "https://api.example.test/api/v1/auth/oauth/google/callback"

    local = Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///:memory:",
        jwt_secret=SecretStr("test-secret-never-return-this-1234567890"),
    )
    assert (
        redirect_uri(local, "google", "http://127.0.0.1:8000/")
        == "http://127.0.0.1:8000/api/v1/auth/oauth/google/callback"
    )

    spec = configured_providers(settings)["google"]
    url = authorize_url(spec, "test-client", callback, "state-token")
    assert url.startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    assert "client_id=test-client" in url
    assert "state=state-token" in url
    assert "response_type=code" in url


def test_state_round_trip_and_tampering() -> None:
    settings = google_settings()
    token, nonce = issue_state(settings, "google")
    assert verify_state(settings, token, "google") == nonce

    with pytest.raises(OAuthError):
        verify_state(settings, token, "facebook")
    with pytest.raises(OAuthError):
        verify_state(settings, token + "x", "google")
    with pytest.raises(OAuthError):
        verify_state(settings, None, "google")


def test_exchange_code_round_trip() -> None:
    settings = google_settings()
    code = issue_exchange_code(settings, "00000000-0000-0000-0000-000000000001", "x")
    user_id, session_id = verify_exchange_code(settings, code)
    assert user_id == "00000000-0000-0000-0000-000000000001"
    assert session_id == "x"
    with pytest.raises(OAuthError):
        verify_exchange_code(settings, code + "x")
    # A state token is not an exchange code.
    state, _ = issue_state(settings, "google")
    with pytest.raises(OAuthError):
        verify_exchange_code(settings, state)


def test_identity_mapping_per_provider() -> None:
    google = build_identity(
        "google",
        {
            "sub": "12345",
            "email": "Ada@Example.test",
            "email_verified": True,
            "given_name": "Ada",
            "family_name": "Lovelace",
        },
    )
    assert google.subject == "12345"
    assert google.email == "ada@example.test"
    assert google.email_verified is True
    assert google.first_name == "Ada"

    facebook = build_identity("facebook", {"id": "fb-1", "name": "Noor Haddad"})
    assert facebook.subject == "fb-1"
    assert facebook.email is None
    assert (facebook.first_name, facebook.last_name) == ("Noor", "Haddad")

    instagram = build_identity(
        "instagram", {"user_id": "1784", "username": "crewww.studio"}
    )
    assert instagram.subject == "1784"
    assert instagram.email is None
    assert instagram.first_name == "crewww.studio"

    email = placeholder_email("instagram", instagram)
    assert email.endswith("@instagram.invalid")
    assert " " not in email


@pytest.mark.asyncio
async def test_providers_endpoint_is_empty_without_keys(client) -> None:
    response = await client.get("/api/v1/auth/oauth/providers")
    assert response.status_code == 200
    assert response.json() == {"providers": []}


@pytest.mark.asyncio
async def test_start_and_callback_require_configured_provider(client) -> None:
    assert (
        await client.get("/api/v1/auth/oauth/google/start", follow_redirects=False)
    ).status_code == 404
    assert (
        await client.get("/api/v1/auth/oauth/google/callback?code=x&state=y")
    ).status_code == 404


@pytest.mark.asyncio
async def test_exchange_endpoint_rejects_bad_codes(client) -> None:
    response = await client.post(
        "/api/v1/auth/oauth/exchange", json={"code": "not-a-real-handoff-code"}
    )
    assert response.status_code == 401
    assert response.json()["detail"]["code"] == "exchange_invalid"


@pytest.mark.asyncio
async def test_exchange_endpoint_is_single_use(client) -> None:
    from datetime import UTC, datetime, timedelta

    from app.core.security import create_access_token, digest_token, new_refresh_token
    from app.models import RefreshSession
    from tests.test_api import create_user

    settings = Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///:memory:",
        jwt_secret=SecretStr("test-secret-never-return-this-1234567890"),
        frontend_origins="http://test",
    )
    user, _ = await create_user(client, email="social@example.com")
    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        record = RefreshSession(
            user_id=user.id,
            token_hash=digest_token(new_refresh_token()),
            expires_at=datetime.now(UTC) + timedelta(days=1),
        )
        session.add(record)
        await session.commit()
        session_id = record.id

    code = issue_exchange_code(settings, user.id, session_id)
    first = await client.post("/api/v1/auth/oauth/exchange", json={"code": code})
    assert first.status_code == 200
    body = first.json()
    assert body["access_token"]
    assert body["user"]["email"] == "social@example.com"
    assert create_access_token(user.id, user.role, settings)

    replay = await client.post("/api/v1/auth/oauth/exchange", json={"code": code})
    assert replay.status_code == 401


@pytest.mark.asyncio
async def test_configured_provider_start_and_state_failures(client) -> None:
    settings = google_settings()
    app = client._transport.app
    previous = app.dependency_overrides[get_settings]
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        providers = await client.get("/api/v1/auth/oauth/providers")
        assert providers.json()["providers"] == [{"name": "google", "label": "Google"}]

        start = await client.get(
            "/api/v1/auth/oauth/google/start", follow_redirects=False
        )
        assert start.status_code == 307
        assert start.headers["location"].startswith(
            "https://accounts.google.com/o/oauth2/v2/auth?"
        )
        assert "crewww_oauth_state" in start.headers["set-cookie"]

        # No state cookie in this client: the callback must fail closed.
        callback = await client.get(
            "/api/v1/auth/oauth/google/callback?code=abc&state=not-a-state",
            follow_redirects=False,
        )
        assert callback.status_code == 303
        assert callback.headers["location"].startswith("http://test/auth/callback?status=error")

        denied = await client.get(
            "/api/v1/auth/oauth/google/callback?error=access_denied",
            follow_redirects=False,
        )
        assert denied.status_code == 303
        assert "reason=access_denied" in denied.headers["location"]
    finally:
        app.dependency_overrides[get_settings] = previous
