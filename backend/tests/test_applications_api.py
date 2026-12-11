"""Endpoint tests for /api/applications (T-024): success + error case per endpoint."""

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
async def job_id(db_session: AsyncSession) -> int:
    job = Job(source="manual", raw_text="JD", content_hash="a" * 64, title="Backend Dev", company="ABC")
    db_session.add(job)
    await db_session.flush()
    return job.id


async def _create(client: AsyncClient, job_id: int) -> int:
    resp = await client.post("/api/applications", json={"job_id": job_id})
    assert resp.status_code == 201, resp.text
    return int(resp.json()["id"])


async def test_post_creates_application(client: AsyncClient, job_id: int) -> None:
    resp = await client.post("/api/applications", json={"job_id": job_id, "next_date": "2026-12-20"})

    assert resp.status_code == 201
    body = resp.json()
    assert body["status"] == "saved"
    assert body["job"]["company"] == "ABC"
    assert body["next_date"] == "2026-12-20"


async def test_post_duplicate_is_409_with_existing_id(client: AsyncClient, job_id: int) -> None:
    app_id = await _create(client, job_id)

    resp = await client.post("/api/applications", json={"job_id": job_id})

    assert resp.status_code == 409
    assert resp.json()["existing_id"] == app_id


async def test_post_missing_job_is_404(client: AsyncClient) -> None:
    resp = await client.post("/api/applications", json={"job_id": 999_999})

    assert resp.status_code == 404


async def test_post_unknown_status_is_422(client: AsyncClient, job_id: int) -> None:
    resp = await client.post("/api/applications", json={"job_id": job_id, "status": "hired"})

    assert resp.status_code == 422


async def test_get_list_and_filter(client: AsyncClient, job_id: int) -> None:
    await _create(client, job_id)

    saved = await client.get("/api/applications", params={"status": "saved"})
    offers = await client.get("/api/applications", params={"status": "offer"})

    assert saved.status_code == 200
    assert len(saved.json()) == 1
    assert offers.json() == []


async def test_get_list_bad_status_is_422(client: AsyncClient) -> None:
    resp = await client.get("/api/applications", params={"status": "nope"})

    assert resp.status_code == 422


async def test_get_one_includes_events(client: AsyncClient, job_id: int) -> None:
    app_id = await _create(client, job_id)

    resp = await client.get(f"/api/applications/{app_id}")

    assert resp.status_code == 200
    assert [e["to_status"] for e in resp.json()["events"]] == ["saved"]


async def test_get_one_missing_is_404(client: AsyncClient) -> None:
    resp = await client.get("/api/applications/999999")

    assert resp.status_code == 404


async def test_patch_status_records_event(client: AsyncClient, job_id: int) -> None:
    app_id = await _create(client, job_id)

    resp = await client.patch(f"/api/applications/{app_id}", json={"status": "applied"})

    assert resp.status_code == 200
    assert [e["to_status"] for e in resp.json()["events"]] == ["saved", "applied"]


async def test_patch_missing_is_404_and_bad_body_is_422(client: AsyncClient, job_id: int) -> None:
    app_id = await _create(client, job_id)

    missing = await client.patch("/api/applications/999999", json={"notes": "x"})
    bad = await client.patch(f"/api/applications/{app_id}", json={"job_id": 5})

    assert missing.status_code == 404
    assert bad.status_code == 422


async def test_delete_then_get_is_404(client: AsyncClient, job_id: int) -> None:
    app_id = await _create(client, job_id)

    deleted = await client.delete(f"/api/applications/{app_id}")
    again = await client.delete(f"/api/applications/{app_id}")

    assert deleted.status_code == 204
    assert again.status_code == 404


async def test_funnel(client: AsyncClient, job_id: int) -> None:
    app_id = await _create(client, job_id)
    await client.patch(f"/api/applications/{app_id}", json={"status": "applied"})

    resp = await client.get("/api/applications/funnel")

    assert resp.status_code == 200
    body = resp.json()
    assert [s["reached"] for s in body["stages"]] == [1, 1, 0, 0, 0]
    assert body["current"]["applied"] == 1


async def test_funnel_rejects_wrong_method(client: AsyncClient) -> None:
    resp = await client.post("/api/applications/funnel")

    assert resp.status_code == 405
