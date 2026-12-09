"""T-010 acceptance: `jobs` table schema — GIN indexes, generated `search_tsv`, status defaults.

These run against the migrated test DB (not `Base.metadata.create_all`), so they prove the
migration itself creates what design.md 6.1 asks for.
"""

import hashlib

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Job


def _job(raw_text: str, **kwargs: object) -> Job:
    return Job(
        source="manual",
        raw_text=raw_text,
        content_hash=hashlib.sha256(raw_text.encode()).hexdigest(),
        **kwargs,
    )


async def _index_methods(session: AsyncSession) -> dict[str, str]:
    rows = await session.execute(
        text("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'jobs'"),
    )
    return {name: definition for name, definition in rows.all()}


async def test_gin_index_on_skills_required(db_session: AsyncSession) -> None:
    indexes = await _index_methods(db_session)

    assert any("USING gin (skills_required)" in d for d in indexes.values()), indexes


async def test_gin_index_on_search_tsv(db_session: AsyncSession) -> None:
    indexes = await _index_methods(db_session)

    assert any("USING gin (search_tsv)" in d for d in indexes.values()), indexes


async def test_search_tsv_is_filled_automatically_and_searchable(db_session: AsyncSession) -> None:
    db_session.add(_job("Tuyển Backend Developer biết FastAPI", title="Backend Python", company="Acme"))
    db_session.add(_job("Frontend React developer", title="Frontend", company="Beta"))
    await db_session.flush()

    query = select(Job.company).where(Job.search_tsv.op("@@")(func.plainto_tsquery("simple", "fastapi")))
    assert (await db_session.execute(query)).scalars().all() == ["Acme"]


async def test_search_tsv_covers_title_and_company(db_session: AsyncSession) -> None:
    db_session.add(_job("nội dung", title="Kỹ sư AI", company="Gamma Labs"))
    await db_session.flush()

    for term in ("gamma", "kỹ sư"):
        query = select(func.count()).where(Job.search_tsv.op("@@")(func.plainto_tsquery("simple", term)))
        assert (await db_session.execute(query)).scalar_one() == 1, term


async def test_search_tsv_updates_when_text_changes(db_session: AsyncSession) -> None:
    job = _job("old content")
    db_session.add(job)
    await db_session.flush()
    job.title = "Kubernetes engineer"
    await db_session.flush()

    query = select(func.count()).where(Job.search_tsv.op("@@")(func.plainto_tsquery("simple", "kubernetes")))
    assert (await db_session.execute(query)).scalar_one() == 1


async def test_defaults_for_status_and_ingest_status(db_session: AsyncSession) -> None:
    job = _job("defaults")
    db_session.add(job)
    await db_session.flush()
    await db_session.refresh(job)

    assert job.status == "new"
    assert job.ingest_status == "pending"
    assert job.created_at is not None


async def test_server_defaults_are_loaded_after_flush_without_refresh(db_session: AsyncSession) -> None:
    # Async SQLAlchemy cannot lazy-load an unloaded attribute (MissingGreenlet). Services will
    # return a Job right after commit, so DB-generated values must come back via RETURNING.
    job = _job("eager defaults", title="Python dev")
    db_session.add(job)
    await db_session.flush()

    assert job.status == "new"
    assert job.ingest_status == "pending"
    assert job.created_at is not None
    assert job.search_tsv is not None


async def test_skills_arrays_round_trip(db_session: AsyncSession) -> None:
    job = _job("arrays", skills_required=["python", "fastapi"], skills_nice=["docker"])
    db_session.add(job)
    await db_session.flush()

    query = select(Job.id).where(Job.skills_required.contains(["fastapi"]))
    assert (await db_session.execute(query)).scalars().all() == [job.id]


async def test_content_hash_is_unique(db_session: AsyncSession) -> None:
    db_session.add(_job("same text"))
    await db_session.flush()

    # Savepoint: the failing INSERT rolls back only to here, leaving the fixture's outer
    # transaction intact so its own rollback at teardown still works cleanly.
    with pytest.raises(IntegrityError):
        async with db_session.begin_nested():
            db_session.add(_job("same text"))


@pytest.mark.parametrize(("column", "value"), [("status", "deleted"), ("ingest_status", "running")])
async def test_invalid_status_values_are_rejected(db_session: AsyncSession, column: str, value: str) -> None:
    with pytest.raises(IntegrityError):
        async with db_session.begin_nested():
            db_session.add(_job(f"bad {column}", **{column: value}))
