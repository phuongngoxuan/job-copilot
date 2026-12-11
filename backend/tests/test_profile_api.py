"""Endpoint tests for /api/profile (T-020a): success + error case per endpoint."""

from collections.abc import AsyncIterator, Iterator
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.main import app

PROFILE: dict[str, Any] = {
    "full_cv_text": "CV text",
    "skills": [{"name": "Node.js", "level": 4}],
    "target_roles": ["backend"],
    "salary_expect_min": 35,
    "preferred_locations": ["Cầu Giấy"],
    "preferred_company_types": ["product"],
    "dealbreakers": [],
}


@pytest.fixture
def overrides(db_session: AsyncSession) -> Iterator[None]:
    async def override_db() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_db] = override_db
    yield
    app.dependency_overrides.clear()


@pytest.fixture
async def client(overrides: None) -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


async def test_get_profile_before_any_save_returns_empty(client: AsyncClient) -> None:
    resp = await client.get("/api/profile")

    assert resp.status_code == 200
    body = resp.json()
    assert body["skills"] == []
    assert body["updated_at"] is None


async def test_put_then_get_returns_saved_profile_with_normalized_skills(client: AsyncClient) -> None:
    put = await client.put("/api/profile", json=PROFILE)
    got = await client.get("/api/profile")

    assert put.status_code == 200, put.text
    assert got.json()["skills"] == [{"name": "nodejs", "level": 4}]
    assert got.json()["salary_expect_min"] == 35


@pytest.mark.parametrize(
    "patch",
    [
        {"salary_expect_min": 0},
        {"skills": [{"name": "react", "level": 9}]},
        {"unknown_field": 1},
    ],
)
async def test_put_invalid_profile_is_422(client: AsyncClient, patch: dict[str, Any]) -> None:
    resp = await client.put("/api/profile", json={**PROFILE, **patch})

    assert resp.status_code == 422


async def test_skill_options_lists_canonical_skills(client: AsyncClient) -> None:
    resp = await client.get("/api/profile/skill-options")

    assert resp.status_code == 200
    assert "python" in resp.json()


async def test_skill_options_rejects_wrong_method(client: AsyncClient) -> None:
    resp = await client.post("/api/profile/skill-options")

    assert resp.status_code == 405
