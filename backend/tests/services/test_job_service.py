"""Unit tests for app/services/job_service.py (T-013). Claude is always `fake_llm`."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient, BudgetExceeded, LLMError
from app.ai.extract import PROMPT_VERSION, TASK, TOOL_NAME
from app.core.config import Settings
from app.db.models import Job, JobStatusEvent
from app.ingest.url_fetch import FetchError
from app.schemas.job import JobCreate, JobFilters, JobUpdate
from app.services import job_service
from app.services.job_service import (
    MAX_TEXT_CHARS,
    DuplicateJobError,
    JobNotFoundError,
    JobTooLargeError,
    content_hash,
    delete_job,
    get_job,
    ingest_job,
    list_jobs,
    normalize_text,
    reanalyze_job,
    update_job_status,
)
from tests.conftest import FakeLLM, make_tool_response, sample_extraction_input

JD_TEXT = "Tuyển Senior Python Backend Engineer, FastAPI, PostgreSQL. Lương $2,000 - $3,500."


def _provider(fake_llm: FakeLLM, db_session: AsyncSession) -> Any:
    @asynccontextmanager
    async def session_factory() -> AsyncIterator[AsyncSession]:
        yield db_session

    async def no_sleep(_: float) -> None:
        return None

    client = AIClient(
        transport=fake_llm,
        session_factory=session_factory,
        settings=Settings(_env_file=None, usd_vnd_rate=26_000),
        sleep=no_sleep,
    )
    return lambda: client


def _ok(**overrides: Any) -> Any:
    return make_tool_response(TOOL_NAME, sample_extraction_input(**overrides))


# ---- normalize_text / content_hash -----------------------------------------------------


def test_normalize_text_collapses_whitespace_and_line_endings() -> None:
    raw = "  Tuyển   dev\r\n\r\n\r\n\r\nPython\t\t3+ năm  \n"

    assert normalize_text(raw) == "Tuyển dev\n\nPython 3+ năm"


def test_normalize_text_unifies_unicode_forms() -> None:
    # "ế" typed as one code point vs. "e" + combining marks: same JD, must hash the same.
    composed = "Tuyển"
    decomposed = "Tuyển"

    assert normalize_text(composed) == normalize_text(decomposed)


def test_normalize_text_treats_non_breaking_space_as_space() -> None:
    assert normalize_text("Python" + chr(0xA0) + chr(0xA0) + "3 năm") == "Python 3 năm"


def test_content_hash_ignores_formatting_only_differences() -> None:
    assert content_hash(normalize_text("A  B\r\nC")) == content_hash(normalize_text("A B\nC "))
    assert len(content_hash("x")) == 64


# ---- ingest_job --------------------------------------------------------------------------


async def test_ingest_text_extracts_normalizes_skills_and_saves(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    fake_llm.script(
        TASK, [_ok(skills_required=["Python", "FastAPI", "Postgres"], skills_nice=["AWS", "aws"])]
    )

    result = await ingest_job(db_session, JobCreate(text=JD_TEXT), _provider(fake_llm, db_session))

    job = result.job
    assert result.message is None
    assert job.ingest_status == "done"
    assert job.source == "manual"
    assert job.title == "Senior Python Backend Engineer"
    assert job.skills_required == ["python", "fastapi", "postgresql"]
    assert job.skills_nice == ["aws"]
    assert (job.salary_min, job.salary_max, job.salary_currency) == (52, 91, "USD")
    assert job.extraction_ver == PROMPT_VERSION
    stored = await db_session.get(Job, job.id)
    assert stored is not None
    assert stored.content_hash == content_hash(normalize_text(JD_TEXT))


async def test_ingest_duplicate_raises_with_existing_id_and_skips_llm(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    fake_llm.script(TASK, [_ok()])
    first = await ingest_job(db_session, JobCreate(text=JD_TEXT), _provider(fake_llm, db_session))

    with pytest.raises(DuplicateJobError) as exc_info:
        # Only whitespace differs → same normalized text → same hash.
        await ingest_job(db_session, JobCreate(text=f"  {JD_TEXT}\n\n"), _provider(fake_llm, db_session))

    assert exc_info.value.existing_id == first.job.id
    assert len(fake_llm.calls) == 1  # no money spent on a JD we already have


async def test_ingest_too_long_text_raises_before_llm(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    with pytest.raises(JobTooLargeError):
        await ingest_job(
            db_session, JobCreate(text="a" * (MAX_TEXT_CHARS + 1)), _provider(fake_llm, db_session)
        )

    assert fake_llm.calls == []
    assert (await db_session.scalars(select(Job))).all() == []


@pytest.mark.parametrize(
    ("error", "expected_in_message"),
    [
        (LLMError("HTTP 500: overloaded"), "AI"),
        (BudgetExceeded("spent $1 of $1"), "ngân sách"),
    ],
)
async def test_ingest_ai_failure_still_saves_job_as_failed(
    fake_llm: FakeLLM, db_session: AsyncSession, error: Exception, expected_in_message: str
) -> None:
    def provider() -> AIClient:
        raise error

    result = await ingest_job(db_session, JobCreate(text=JD_TEXT), provider)

    assert result.job.ingest_status == "failed"
    assert result.job.raw_text == normalize_text(JD_TEXT)
    assert result.message is not None
    assert expected_in_message in result.message


async def test_ingest_unexpected_error_still_saves_failed_not_pending(db_session: AsyncSession) -> None:
    # e.g. settings.model_fast missing from MODEL_PRICES → ValueError inside AIClient.call.
    def provider() -> AIClient:
        raise ValueError("no price configured for model")

    result = await ingest_job(db_session, JobCreate(text=JD_TEXT), provider)

    assert result.job.ingest_status == "failed"
    assert result.message is not None


async def test_ingest_concurrent_duplicate_insert_reports_existing_id(
    fake_llm: FakeLLM, db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    existing = await _seed(db_session, JD_TEXT)
    await db_session.commit()
    real_find = job_service._find_id_by_hash
    calls = {"n": 0}

    async def miss_first_lookup(session: AsyncSession, digest: str) -> int | None:
        # Simulates the race: the pre-check runs before the other request's insert lands.
        calls["n"] += 1
        return None if calls["n"] == 1 else await real_find(session, digest)

    monkeypatch.setattr(job_service, "_find_id_by_hash", miss_first_lookup)

    with pytest.raises(DuplicateJobError) as exc_info:
        await ingest_job(db_session, JobCreate(text=JD_TEXT), _provider(fake_llm, db_session))

    assert exc_info.value.existing_id == existing.id
    assert fake_llm.calls == []


async def test_ingest_url_too_long_page_is_fetch_error_with_paste_hint(
    fake_llm: FakeLLM, db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def long_page(url: str) -> str:
        return "word " * MAX_TEXT_CHARS

    monkeypatch.setattr(job_service, "fetch_url_text", long_page)

    with pytest.raises(FetchError, match="Hãy dán nội dung JD"):
        await ingest_job(
            db_session, JobCreate(url="https://example.com/long"), _provider(fake_llm, db_session)
        )


async def test_ingest_invalid_extraction_saves_failed(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    bad = make_tool_response(TOOL_NAME, {"title": ""})
    fake_llm.script(TASK, [bad, bad])

    result = await ingest_job(db_session, JobCreate(text=JD_TEXT), _provider(fake_llm, db_session))

    assert result.job.ingest_status == "failed"
    assert result.message is not None


async def test_ingest_url_fetches_text_and_records_source(
    fake_llm: FakeLLM, db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def fake_fetch(url: str) -> str:
        assert url == "https://example.com/jd/1"
        return JD_TEXT

    monkeypatch.setattr(job_service, "fetch_url_text", fake_fetch)
    fake_llm.script(TASK, [_ok()])

    result = await ingest_job(
        db_session, JobCreate(url="https://example.com/jd/1"), _provider(fake_llm, db_session)
    )

    assert result.job.source == "url"
    assert result.job.source_url == "https://example.com/jd/1"
    assert result.job.ingest_status == "done"


async def test_ingest_url_fetch_error_propagates_and_saves_nothing(
    fake_llm: FakeLLM, db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def failing_fetch(url: str) -> str:
        raise FetchError("Trang yêu cầu đăng nhập. Hãy dán nội dung JD.")

    monkeypatch.setattr(job_service, "fetch_url_text", failing_fetch)

    with pytest.raises(FetchError):
        await ingest_job(db_session, JobCreate(url="https://example.com/x"), _provider(fake_llm, db_session))

    assert (await db_session.scalars(select(Job))).all() == []


# ---- reanalyze ---------------------------------------------------------------------------


async def test_reanalyze_failed_job_fills_fields(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    def broken() -> AIClient:
        raise LLMError("down")

    failed = await ingest_job(db_session, JobCreate(text=JD_TEXT), broken)
    fake_llm.script(TASK, [_ok()])

    result = await reanalyze_job(db_session, failed.job.id, _provider(fake_llm, db_session))

    assert result.job.id == failed.job.id
    assert result.job.ingest_status == "done"
    assert result.job.title == "Senior Python Backend Engineer"
    assert result.message is None


async def test_reanalyze_failure_keeps_previous_fields(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    fake_llm.script(TASK, [_ok()])
    done = await ingest_job(db_session, JobCreate(text=JD_TEXT), _provider(fake_llm, db_session))

    def broken() -> AIClient:
        raise LLMError("down")

    result = await reanalyze_job(db_session, done.job.id, broken)

    assert result.job.ingest_status == "failed"
    assert result.job.title == "Senior Python Backend Engineer"  # old analysis not wiped
    assert result.message is not None


async def test_reanalyze_missing_job_raises(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    with pytest.raises(JobNotFoundError):
        await reanalyze_job(db_session, 999_999, _provider(fake_llm, db_session))


# ---- read / update / delete ----------------------------------------------------------------


async def _seed(db_session: AsyncSession, raw: str, **fields: Any) -> Job:
    text = normalize_text(raw)
    job = Job(source=fields.pop("source", "manual"), raw_text=text, content_hash=content_hash(text), **fields)
    db_session.add(job)
    await db_session.flush()
    return job


async def test_list_jobs_filters_and_paginates(db_session: AsyncSession) -> None:
    await _seed(
        db_session, "jd a fastapi", title="A", level="senior", final_score=80, skills_required=["python"]
    )
    await _seed(
        db_session, "jd b react", title="B", level="junior", final_score=40, skills_required=["react"]
    )
    await _seed(
        db_session, "jd c django", title="C", level="senior", final_score=60, skills_required=["python"]
    )

    page = await list_jobs(db_session, JobFilters(level="senior", sort="-final_score"))
    assert [j.title for j in page.items] == ["A", "C"]
    assert page.total == 2

    by_skill = await list_jobs(db_session, JobFilters(skill="Python", min_score=70))
    assert [j.title for j in by_skill.items] == ["A"]

    by_text = await list_jobs(db_session, JobFilters(q="react"))
    assert [j.title for j in by_text.items] == ["B"]

    second_page = await list_jobs(db_session, JobFilters(sort="final_score", page=2, page_size=2))
    assert [j.title for j in second_page.items] == ["A"]
    assert second_page.total == 3


async def test_list_jobs_sort_by_score_puts_unscored_last(db_session: AsyncSession) -> None:
    await _seed(db_session, "unscored", title="U")
    await _seed(db_session, "scored", title="S", final_score=10)

    page = await list_jobs(db_session, JobFilters(sort="-final_score"))

    assert [j.title for j in page.items] == ["S", "U"]


async def test_get_update_delete_job(db_session: AsyncSession) -> None:
    job = await _seed(db_session, "some jd", title="X")

    assert (await get_job(db_session, job.id)).title == "X"
    updated = await update_job_status(db_session, job.id, JobUpdate(status="saved"))
    assert updated.status == "saved"

    await delete_job(db_session, job.id)
    with pytest.raises(JobNotFoundError):
        await get_job(db_session, job.id)


async def test_status_change_records_one_event_and_repeat_records_none(db_session: AsyncSession) -> None:
    job = await _seed(db_session, "decided jd", title="D")

    await update_job_status(db_session, job.id, JobUpdate(status="saved"))
    # Same status again (double click on "Lưu"): not a decision, must not skew the KPI.
    await update_job_status(db_session, job.id, JobUpdate(status="saved"))
    await update_job_status(db_session, job.id, JobUpdate(status="ignored"))

    events = (
        await db_session.scalars(
            select(JobStatusEvent).where(JobStatusEvent.job_id == job.id).order_by(JobStatusEvent.id)
        )
    ).all()
    assert [(e.from_status, e.to_status) for e in events] == [("new", "saved"), ("saved", "ignored")]
    # No should_apply suggestion exists yet (T-023), so nothing to compare against.
    assert all(e.suggested_apply is None for e in events)


async def test_get_missing_job_raises_not_found(db_session: AsyncSession) -> None:
    with pytest.raises(JobNotFoundError):
        await get_job(db_session, 999_999)


async def test_update_missing_job_raises_not_found(db_session: AsyncSession) -> None:
    with pytest.raises(JobNotFoundError):
        await update_job_status(db_session, 999_999, JobUpdate(status="saved"))


async def test_delete_missing_job_raises_not_found(db_session: AsyncSession) -> None:
    with pytest.raises(JobNotFoundError):
        await delete_job(db_session, 999_999)
