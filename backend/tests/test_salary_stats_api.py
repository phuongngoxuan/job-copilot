"""Endpoint tests for /api/stats/salary and /api/stats/my-market-rate (T-027a).

The numbers are covered by tests/services/test_salary_stats_service.py; here: wiring + 422s.
"""

from collections.abc import AsyncIterator, Iterator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PROFILE_ID, Job, Profile
from app.db.session import get_db
from app.main import app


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


@pytest.fixture
async def seeded(db_session: AsyncSession) -> None:
    db_session.add(Profile(id=PROFILE_ID, skills=[{"name": "python", "level": 4}]))
    db_session.add(
        Job(
            source="manual",
            raw_text="JD",
            content_hash="m" * 64,
            title="Backend Dev",
            level="middle",
            salary_min=25,
            salary_max=35,
            skills_required=["python", "fastapi"],
            ingest_status="done",
        )
    )
    await db_session.flush()


async def test_get_salary(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/salary", params={"level": "middle", "skill": "python"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["skill"] == "python"
    assert body["overall"] == {
        "level": None,
        "n": 1,
        "p25": 30,
        "p50": 30,
        "p75": 30,
        "low_confidence": True,
    }
    assert [b["level"] for b in body["levels"]] == ["middle"]


async def test_get_salary_rejects_unknown_level(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/salary", params={"level": "wizard"})

    assert resp.status_code == 422


async def test_get_my_market_rate(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/my-market-rate", params={"level": "middle"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["level"] == "middle"
    assert body["n"] == 1
    assert body["p50"] == 30
    assert body["profile_skills"] == 1
    assert body["min_skill_match"] == 0.5


async def test_get_my_market_rate_rejects_unknown_level(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/my-market-rate", params={"level": "boss"})

    assert resp.status_code == 422
