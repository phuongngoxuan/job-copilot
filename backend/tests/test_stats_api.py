"""Endpoint tests for /api/stats (T-026a): success + error case per endpoint.

The numbers themselves are covered by tests/services/test_stats_service.py with a pinned date;
here a JD created "now" just proves the wiring (query params → service → JSON).
"""

from collections.abc import AsyncIterator, Iterator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Job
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
    db_session.add(
        Job(
            source="manual",
            raw_text="JD",
            content_hash="s" * 64,
            title="Backend Dev",
            skills_required=["python", "fastapi"],
            work_mode="remote",
            company_type="product",
            ingest_status="done",
        )
    )
    await db_session.flush()


async def test_get_skills(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/skills", params={"weeks": 4, "role": "backend"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["weeks"] == 4
    assert body["total_jobs"] == 1
    assert [s["skill"] for s in body["skills"]] == ["fastapi", "python"]


@pytest.mark.parametrize("weeks", [0, 53])
async def test_get_skills_weeks_out_of_range_is_422(client: AsyncClient, weeks: int) -> None:
    resp = await client.get("/api/stats/skills", params={"weeks": weeks})

    assert resp.status_code == 422


async def test_get_skill_trend(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/skills/trend", params=[("skills", "Python"), ("weeks", "2")])

    assert resp.status_code == 200
    body = resp.json()
    assert len(body["weeks"]) == 2
    assert body["series"][0]["skill"] == "python"
    assert body["series"][0]["counts"][-1] == 1


async def test_get_skill_trend_without_skills_is_422(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/skills/trend")

    assert resp.status_code == 422


async def test_get_skill_trend_more_than_five_skills_is_422(client: AsyncClient) -> None:
    params = [("skills", s) for s in ("a", "b", "c", "d", "e", "f")]

    resp = await client.get("/api/stats/skills/trend", params=params)

    assert resp.status_code == 422


async def test_get_work_mode(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/work-mode")

    assert resp.status_code == 200
    assert {i["value"]: i["count"] for i in resp.json()["items"]}["remote"] == 1


async def test_get_work_mode_role_too_long_is_422(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/work-mode", params={"role": "x" * 101})

    assert resp.status_code == 422


async def test_get_company_type(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/company-type", params={"weeks": 12})

    assert resp.status_code == 200
    assert {i["value"]: i["count"] for i in resp.json()["items"]}["product"] == 1


async def test_get_company_type_bad_weeks_is_422(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/company-type", params={"weeks": "abc"})

    assert resp.status_code == 422


async def test_get_learn_next(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/learn-next")

    assert resp.status_code == 200
    assert [i["skill"] for i in resp.json()["items"]] == ["fastapi", "python"]


async def test_get_learn_next_bad_weeks_is_422(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/learn-next", params={"weeks": -1})

    assert resp.status_code == 422


async def test_get_ai_cost(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/ai-cost", params={"days": 7})

    assert resp.status_code == 200
    body = resp.json()
    assert body["days"] == 7
    assert len(body["by_day"]) == 7
    assert body["total_usd"] == 0


async def test_get_kpis(client: AsyncClient) -> None:
    resp = await client.get("/api/stats/kpi", params={"weeks": 4})

    assert resp.status_code == 200
    body = resp.json()
    assert len(body["weeks"]) == 4
    assert [i["key"] for i in body["items"]] == [f"U{n}" for n in range(1, 13)]
    assert all(len(i["weekly"]) in (0, 4) for i in body["items"])


@pytest.mark.parametrize("weeks", [1, 53])
async def test_get_kpis_weeks_out_of_range_is_422(client: AsyncClient, weeks: int) -> None:
    # 1 week is rejected too: a sparkline needs at least two points.
    resp = await client.get("/api/stats/kpi", params={"weeks": weeks})

    assert resp.status_code == 422


async def test_get_today(client: AsyncClient, seeded: None) -> None:
    resp = await client.get("/api/stats/today")

    assert resp.status_code == 200
    body = resp.json()
    # The seeded JD was created "now", so it is one of today's new JDs.
    assert body["new_since_yesterday"] == 1
    assert body["apply_target_week"] == 10
    assert set(body) == {
        "today",
        "new_since_yesterday",
        "very_good",
        "upcoming_interviews",
        "applied_this_week",
        "apply_target_week",
    }


async def test_post_today_is_405(client: AsyncClient) -> None:
    # Read-only summary: there is nothing to create.
    resp = await client.post("/api/stats/today")

    assert resp.status_code == 405


@pytest.mark.parametrize("days", [0, 91])
async def test_get_ai_cost_days_out_of_range_is_422(client: AsyncClient, days: int) -> None:
    resp = await client.get("/api/stats/ai-cost", params={"days": days})

    assert resp.status_code == 422
