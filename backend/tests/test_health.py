"""Tests for GET /health and the request-id middleware."""

import uuid
from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient

from app import __version__
from app.core.config import Settings
from app.db.health import ping_database
from app.main import app


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


async def test_health_ok_when_db_reachable(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.services.health.ping_database", lambda url: True)
    monkeypatch.setattr("app.services.health.get_settings", lambda: _settings("postgresql+psycopg://x/y"))

    resp = await client.get("/health")

    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "version": __version__, "db": "ok"}


async def test_health_reports_db_error_when_unreachable(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("app.services.health.ping_database", lambda url: False)
    monkeypatch.setattr("app.services.health.get_settings", lambda: _settings("postgresql+psycopg://x/y"))

    resp = await client.get("/health")

    # The API itself is alive, so status stays 200; the db field tells the caller what is broken.
    assert resp.status_code == 200
    assert resp.json()["db"] == "error"
    assert resp.json()["status"] == "ok"


async def test_health_reports_unconfigured_without_database_url(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def must_not_be_called(url: str) -> bool:
        raise AssertionError("ping_database should not run without a DATABASE_URL")

    monkeypatch.setattr("app.services.health.ping_database", must_not_be_called)
    monkeypatch.setattr("app.services.health.get_settings", lambda: _settings(""))

    resp = await client.get("/health")

    assert resp.status_code == 200
    assert resp.json()["db"] == "unconfigured"


async def test_request_id_is_echoed(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.services.health.get_settings", lambda: _settings(""))

    resp = await client.get("/health", headers={"X-Request-ID": "abc-123"})

    assert resp.headers["X-Request-ID"] == "abc-123"


async def test_request_id_is_generated_when_missing(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("app.services.health.get_settings", lambda: _settings(""))

    resp = await client.get("/health")

    # Raises ValueError if the generated id is not a valid UUID.
    uuid.UUID(resp.headers["X-Request-ID"])


async def test_unknown_route_returns_404(client: AsyncClient) -> None:
    resp = await client.get("/does-not-exist")

    assert resp.status_code == 404
    assert "X-Request-ID" in resp.headers


async def test_openapi_docs_available(client: AsyncClient) -> None:
    resp = await client.get("/openapi.json")

    assert resp.status_code == 200
    assert resp.json()["info"]["title"] == "Job Copilot API"


def test_ping_database_returns_false_for_unreachable_host() -> None:
    # Port 1 on localhost is essentially never a Postgres server, so the connect fails fast.
    assert ping_database("postgresql+psycopg://u:p@127.0.0.1:1/none") is False


def _settings(database_url: str) -> Settings:
    return Settings(database_url=database_url, _env_file=None)
