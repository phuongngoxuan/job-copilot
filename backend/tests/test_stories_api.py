"""Endpoint tests for /api/stories (T-030a): each endpoint has a success and an error case."""

from collections.abc import AsyncIterator, Iterator
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient, LLMError
from app.ai.story_review import TASK, TOOL_NAME
from app.api.jobs import get_ai_client_provider
from app.db.session import get_db
from app.main import app
from app.services.story_service import MSG_AI_FAILED
from tests.conftest import FakeLLM, make_tool_response

BODY: dict[str, Any] = {
    "project": "Shop API",
    "title": "Tối ưu API giảm latency 60%",
    "situation": "API chậm.",
    "task": "Tôi giảm p95.",
    "action": "Tôi thêm cache.",
    "result": "p95 xuống 450ms.",
    "metrics": "-60%",
    "tech": ["Python"],
    "tags": ["performance"],
}


@pytest.fixture
def overrides(db_session: AsyncSession, fake_ai_client: AIClient) -> Iterator[None]:
    async def override_db() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_ai_client_provider] = lambda: lambda: fake_ai_client
    yield
    app.dependency_overrides.clear()


@pytest.fixture
async def client(overrides: None) -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


async def _create(client: AsyncClient) -> dict[str, Any]:
    resp = await client.post("/api/stories", json=BODY)
    assert resp.status_code == 201, resp.text
    story: dict[str, Any] = resp.json()
    return story


async def test_post_story_returns_201(client: AsyncClient) -> None:
    story = await _create(client)

    assert story["title"] == BODY["title"]
    assert story["tech"] == ["python"]
    assert {"id", "created_at", "updated_at"} <= story.keys()


async def test_post_story_without_title_returns_422(client: AsyncClient) -> None:
    resp = await client.post("/api/stories", json={**BODY, "title": "  "})
    assert resp.status_code == 422


async def test_post_story_with_unknown_field_returns_422(client: AsyncClient) -> None:
    resp = await client.post("/api/stories", json={**BODY, "embedding": [0.1]})
    assert resp.status_code == 422


async def test_list_stories_returns_created(client: AsyncClient) -> None:
    story = await _create(client)

    resp = await client.get("/api/stories")

    assert resp.status_code == 200
    assert story["id"] in [s["id"] for s in resp.json()]


async def test_get_story_ok_and_404(client: AsyncClient) -> None:
    story = await _create(client)

    assert (await client.get(f"/api/stories/{story['id']}")).json() == story
    missing = await client.get("/api/stories/999999")
    assert missing.status_code == 404
    assert "999999" in missing.json()["detail"]


async def test_put_story_replaces_fields(client: AsyncClient) -> None:
    story = await _create(client)

    resp = await client.put(f"/api/stories/{story['id']}", json={**BODY, "title": "Mới", "result": ""})

    assert resp.status_code == 200
    assert resp.json()["title"] == "Mới"
    assert resp.json()["result"] is None


async def test_put_missing_story_returns_404(client: AsyncClient) -> None:
    resp = await client.put("/api/stories/999999", json=BODY)
    assert resp.status_code == 404


async def test_put_story_too_long_section_returns_422(client: AsyncClient) -> None:
    story = await _create(client)
    resp = await client.put(f"/api/stories/{story['id']}", json={**BODY, "action": "x" * 5001})
    assert resp.status_code == 422


async def test_delete_story_then_404(client: AsyncClient) -> None:
    story = await _create(client)

    assert (await client.delete(f"/api/stories/{story['id']}")).status_code == 204
    assert (await client.delete(f"/api/stories/{story['id']}")).status_code == 404


async def test_review_story_returns_issues(client: AsyncClient, fake_llm: FakeLLM) -> None:
    story = await _create(client)
    assessment = {"has_metrics": True, "has_personal_role": False, "suggestions": ["Nói rõ phần của bạn"]}
    fake_llm.script(TASK, [make_tool_response(TOOL_NAME, assessment)])

    resp = await client.post(f"/api/stories/{story['id']}/review")

    assert resp.status_code == 200
    body = resp.json()
    assert [i["kind"] for i in body["issues"]] == ["missing_personal_role"]
    assert body["suggestions"] == ["Nói rõ phần của bạn"]
    assert body["word_count"] > 0


async def test_review_story_ai_down_returns_503(client: AsyncClient, fake_llm: FakeLLM) -> None:
    story = await _create(client)
    fake_llm.script(TASK, [LLMError("HTTP 400: bad request")])

    resp = await client.post(f"/api/stories/{story['id']}/review")

    assert resp.status_code == 503
    assert resp.json()["detail"] == MSG_AI_FAILED


async def test_review_missing_story_returns_404(client: AsyncClient) -> None:
    resp = await client.post("/api/stories/999999/review")
    assert resp.status_code == 404
