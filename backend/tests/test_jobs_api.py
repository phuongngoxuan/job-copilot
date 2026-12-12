"""Endpoint tests for /api/jobs (T-013): each endpoint has a success and an error case.

The app's DB session and AI client are swapped through FastAPI dependency overrides, so the
requests run inside the per-test rolled-back transaction and Claude is always `fake_llm`.
"""

from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient, LLMError
from app.ai.extract import TASK, TOOL_NAME
from app.api.jobs import get_ai_client_provider
from app.core.config import Settings
from app.db.session import get_db
from app.ingest.url_fetch import BlockedUrlError
from app.main import app
from app.services import job_service
from app.services.job_service import MAX_TEXT_CHARS
from tests.conftest import FakeLLM, make_tool_response, sample_extraction_input

JD_TEXT = "Tuyển Senior Python Backend Engineer, FastAPI, PostgreSQL. Lương $2,000 - $3,500."


@pytest.fixture
def ai_state() -> dict[str, Any]:
    # Tests flip "broken" to simulate Claude being down for the next request.
    return {"broken": False}


@pytest.fixture
def overrides(db_session: AsyncSession, fake_llm: FakeLLM, ai_state: dict[str, Any]) -> Iterator[None]:
    @asynccontextmanager
    async def session_factory() -> AsyncIterator[AsyncSession]:
        yield db_session

    async def no_sleep(_: float) -> None:
        return None

    ai_client = AIClient(
        transport=fake_llm,
        session_factory=session_factory,
        settings=Settings(_env_file=None, usd_vnd_rate=26_000),
        sleep=no_sleep,
    )

    def provider() -> AIClient:
        if ai_state["broken"]:
            raise LLMError("HTTP 529: overloaded")
        return ai_client

    async def override_db() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_ai_client_provider] = lambda: provider
    yield
    app.dependency_overrides.clear()


@pytest.fixture
async def client(overrides: None) -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


def _script_ok(fake_llm: FakeLLM, n: int = 1) -> None:
    fake_llm.script(TASK, [make_tool_response(TOOL_NAME, sample_extraction_input()) for _ in range(n)])


async def _create(client: AsyncClient, fake_llm: FakeLLM, text: str = JD_TEXT) -> dict[str, Any]:
    _script_ok(fake_llm)
    resp = await client.post("/api/jobs", json={"text": text})
    assert resp.status_code == 201, resp.text
    job: dict[str, Any] = resp.json()["job"]
    return job


# ---- POST /api/jobs -----------------------------------------------------------------------


async def test_post_job_text_returns_201_with_extraction(client: AsyncClient, fake_llm: FakeLLM) -> None:
    _script_ok(fake_llm)

    resp = await client.post("/api/jobs", json={"text": JD_TEXT})

    assert resp.status_code == 201
    body = resp.json()
    assert body["message"] is None
    assert body["job"]["ingest_status"] == "done"
    assert body["job"]["title"] == "Senior Python Backend Engineer"
    assert body["job"]["skills_required"] == ["python", "fastapi", "postgresql"]


async def test_post_duplicate_job_returns_409_with_existing_id(
    client: AsyncClient, fake_llm: FakeLLM
) -> None:
    job = await _create(client, fake_llm)

    resp = await client.post("/api/jobs", json={"text": JD_TEXT + "\n\n  "})

    assert resp.status_code == 409
    assert resp.json()["existing_id"] == job["id"]


async def test_post_text_over_limit_returns_413(client: AsyncClient) -> None:
    resp = await client.post("/api/jobs", json={"text": "x" * (MAX_TEXT_CHARS + 1)})

    assert resp.status_code == 413


async def test_post_ai_failure_saves_job_and_returns_202(
    client: AsyncClient, ai_state: dict[str, Any]
) -> None:
    ai_state["broken"] = True

    resp = await client.post("/api/jobs", json={"text": JD_TEXT})

    assert resp.status_code == 202
    body = resp.json()
    assert body["job"]["ingest_status"] == "failed"
    assert body["message"]
    # The JD really was stored: it can be fetched afterwards.
    assert (await client.get(f"/api/jobs/{body['job']['id']}")).status_code == 200


@pytest.mark.parametrize("payload", [{}, {"text": "  "}, {"text": "a", "url": "https://x.y"}, {"txt": "a"}])
async def test_post_invalid_body_returns_422(client: AsyncClient, payload: dict[str, Any]) -> None:
    resp = await client.post("/api/jobs", json=payload)

    assert resp.status_code == 422


async def test_post_url_fetch_error_returns_422_with_message(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def blocked(url: str) -> str:
        raise BlockedUrlError("Link trỏ tới địa chỉ nội bộ, không được phép. Hãy dán nội dung JD.")

    monkeypatch.setattr(job_service, "fetch_url_text", blocked)

    resp = await client.post("/api/jobs", json={"url": "http://169.254.169.254/"})

    assert resp.status_code == 422
    assert "Hãy dán nội dung JD" in resp.json()["detail"]


async def test_post_url_success(
    client: AsyncClient, fake_llm: FakeLLM, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def fetch(url: str) -> str:
        return JD_TEXT

    monkeypatch.setattr(job_service, "fetch_url_text", fetch)
    _script_ok(fake_llm)

    resp = await client.post("/api/jobs", json={"url": "https://example.com/jd"})

    assert resp.status_code == 201
    assert resp.json()["job"]["source_url"] == "https://example.com/jd"


# ---- GET /api/jobs -------------------------------------------------------------------------


async def test_list_jobs_returns_page(client: AsyncClient, fake_llm: FakeLLM) -> None:
    await _create(client, fake_llm)

    resp = await client.get("/api/jobs", params={"skill": "python", "page_size": 10})

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["page"] == 1
    assert "raw_text" not in body["items"][0]


@pytest.mark.parametrize(
    "params", [{"page": 0}, {"page_size": 101}, {"sort": "title"}, {"status": "archived"}, {"min_score": -1}]
)
async def test_list_jobs_invalid_query_returns_422(client: AsyncClient, params: dict[str, Any]) -> None:
    resp = await client.get("/api/jobs", params=params)

    assert resp.status_code == 422


# ---- GET/PATCH/DELETE /api/jobs/{id} ------------------------------------------------------


async def test_get_job_returns_detail(client: AsyncClient, fake_llm: FakeLLM) -> None:
    job = await _create(client, fake_llm)

    resp = await client.get(f"/api/jobs/{job['id']}")

    assert resp.status_code == 200
    assert resp.json()["raw_text"].startswith("Tuyển Senior Python")


async def test_get_missing_job_returns_404(client: AsyncClient) -> None:
    assert (await client.get("/api/jobs/999999")).status_code == 404


async def test_patch_job_status(client: AsyncClient, fake_llm: FakeLLM) -> None:
    job = await _create(client, fake_llm)

    resp = await client.patch(f"/api/jobs/{job['id']}", json={"status": "saved"})

    assert resp.status_code == 200
    assert resp.json()["status"] == "saved"


async def test_patch_invalid_status_returns_422(client: AsyncClient, fake_llm: FakeLLM) -> None:
    job = await _create(client, fake_llm)

    resp = await client.patch(f"/api/jobs/{job['id']}", json={"status": "archived"})

    assert resp.status_code == 422


async def test_patch_missing_job_returns_404(client: AsyncClient) -> None:
    resp = await client.patch("/api/jobs/999999", json={"status": "saved"})

    assert resp.status_code == 404


async def test_delete_job_returns_204_then_404(client: AsyncClient, fake_llm: FakeLLM) -> None:
    job = await _create(client, fake_llm)

    assert (await client.delete(f"/api/jobs/{job['id']}")).status_code == 204
    assert (await client.delete(f"/api/jobs/{job['id']}")).status_code == 404


# ---- POST /api/jobs/{id}/reanalyze ---------------------------------------------------------


async def test_reanalyze_failed_job_returns_200_done(
    client: AsyncClient, fake_llm: FakeLLM, ai_state: dict[str, Any]
) -> None:
    ai_state["broken"] = True
    failed = (await client.post("/api/jobs", json={"text": JD_TEXT})).json()["job"]
    ai_state["broken"] = False
    _script_ok(fake_llm)

    resp = await client.post(f"/api/jobs/{failed['id']}/reanalyze")

    assert resp.status_code == 200
    assert resp.json()["job"]["ingest_status"] == "done"


async def test_reanalyze_ai_failure_returns_202(
    client: AsyncClient, fake_llm: FakeLLM, ai_state: dict[str, Any]
) -> None:
    job = await _create(client, fake_llm)
    ai_state["broken"] = True

    resp = await client.post(f"/api/jobs/{job['id']}/reanalyze")

    assert resp.status_code == 202
    assert resp.json()["job"]["ingest_status"] == "failed"


async def test_reanalyze_missing_job_returns_404(client: AsyncClient) -> None:
    assert (await client.post("/api/jobs/999999/reanalyze")).status_code == 404
