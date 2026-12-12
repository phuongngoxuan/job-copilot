"""Unit tests for application_service (T-024): tracker CRUD, status history, funnel."""

from datetime import UTC, date, datetime
from typing import get_args

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import APPLICATION_STATUSES, Application, ApplicationEvent, Job
from app.schemas.application import ApplicationCreate, ApplicationStatus, ApplicationUpdate
from app.services import application_service
from app.services.application_service import (
    ApplicationExistsError,
    ApplicationNotFoundError,
)
from app.services.job_service import JobNotFoundError

OLD = datetime(2026, 1, 1, tzinfo=UTC)


async def _job(session: AsyncSession, n: int = 1) -> int:
    job = Job(source="manual", raw_text=f"JD {n}", content_hash=f"{n:064d}", title=f"Dev {n}", company="ABC")
    session.add(job)
    await session.flush()
    return job.id


async def _app(session: AsyncSession, n: int = 1, status: str = "saved") -> int:
    job_id = await _job(session, n)
    created = await application_service.create_application(
        session, ApplicationCreate.model_validate({"job_id": job_id, "status": status})
    )
    return created.id


async def _move(session: AsyncSession, app_id: int, *statuses: str) -> None:
    for status in statuses:
        await application_service.update_application(
            session, app_id, ApplicationUpdate.model_validate({"status": status})
        )


async def _event_count(session: AsyncSession, app_id: int) -> int:
    stmt = select(func.count()).select_from(ApplicationEvent).where(ApplicationEvent.application_id == app_id)
    return await session.scalar(stmt) or 0


async def test_create_returns_application_with_job_summary_and_first_event(db_session: AsyncSession) -> None:
    job_id = await _job(db_session)

    created = await application_service.create_application(
        db_session, ApplicationCreate.model_validate({"job_id": job_id, "next_step": "Gửi CV"})
    )
    detail = await application_service.get_application(db_session, created.id)

    assert created.status == "saved"
    assert created.job.title == "Dev 1"
    assert created.next_step == "Gửi CV"
    assert [(e.from_status, e.to_status) for e in detail.events] == [(None, "saved")]


async def test_create_for_missing_job_raises_not_found(db_session: AsyncSession) -> None:
    with pytest.raises(JobNotFoundError):
        await application_service.create_application(db_session, ApplicationCreate(job_id=999_999))


async def test_second_application_for_same_job_raises_exists_with_id(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)
    detail = await application_service.get_application(db_session, app_id)

    with pytest.raises(ApplicationExistsError) as exc_info:
        await application_service.create_application(db_session, ApplicationCreate(job_id=detail.job_id))

    assert exc_info.value.existing_id == app_id


async def test_each_status_change_writes_exactly_one_event(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)

    await _move(db_session, app_id, "applied", "screening", "interview")
    detail = await application_service.get_application(db_session, app_id)

    assert [(e.from_status, e.to_status) for e in detail.events] == [
        (None, "saved"),
        ("saved", "applied"),
        ("applied", "screening"),
        ("screening", "interview"),
    ]


async def test_update_without_status_change_writes_no_event(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)

    await application_service.update_application(db_session, app_id, ApplicationUpdate(notes="Gọi lại thứ 2"))
    await _move(db_session, app_id, "saved")  # same status again
    detail = await application_service.get_application(db_session, app_id)

    assert detail.notes == "Gọi lại thứ 2"
    assert await _event_count(db_session, app_id) == 1


async def _age_status(session: AsyncSession, app_id: int) -> None:
    # now() is the transaction start time and each test is one transaction, so "it changed" is
    # only observable from a timestamp set in the past by hand.
    await session.execute(update(Application).where(Application.id == app_id).values(status_changed_at=OLD))


async def test_editing_notes_keeps_days_in_status(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)
    await _age_status(db_session, app_id)

    await application_service.update_application(db_session, app_id, ApplicationUpdate(notes="Đã gọi HR"))
    detail = await application_service.get_application(db_session, app_id)

    assert detail.status_changed_at == OLD


async def test_status_change_resets_days_in_status(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)
    await _age_status(db_session, app_id)

    await _move(db_session, app_id, "applied")
    detail = await application_service.get_application(db_session, app_id)

    assert detail.status_changed_at > OLD


def test_status_lists_in_schema_and_db_match() -> None:
    # Two lists (Pydantic Literal for 422s, tuple for the DB CHECK): a status added to only one
    # would make valid requests fail with a 500, or the DB accept what the API never returns.
    assert get_args(ApplicationStatus) == APPLICATION_STATUSES


async def test_moving_to_applied_sets_applied_at_today_when_empty(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)

    await _move(db_session, app_id, "applied")
    detail = await application_service.get_application(db_session, app_id)

    assert detail.applied_at == date.today()


async def test_explicit_applied_at_is_kept(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)

    await application_service.update_application(
        db_session, app_id, ApplicationUpdate(status="applied", applied_at=date(2026, 12, 1))
    )
    detail = await application_service.get_application(db_session, app_id)

    assert detail.applied_at == date(2026, 12, 1)


async def test_explicit_null_applied_at_wins_over_automatic_date(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)

    await application_service.update_application(
        db_session, app_id, ApplicationUpdate.model_validate({"status": "applied", "applied_at": None})
    )
    detail = await application_service.get_application(db_session, app_id)

    assert detail.status == "applied"
    assert detail.applied_at is None


async def test_patch_can_clear_a_field_with_null(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)
    await application_service.update_application(db_session, app_id, ApplicationUpdate(next_step="PV vòng 1"))

    await application_service.update_application(
        db_session, app_id, ApplicationUpdate.model_validate({"next_step": None})
    )
    detail = await application_service.get_application(db_session, app_id)

    assert detail.next_step is None


def test_patch_rejects_null_status() -> None:
    with pytest.raises(ValidationError):
        ApplicationUpdate.model_validate({"status": None})


async def test_list_filters_by_status(db_session: AsyncSession) -> None:
    first = await _app(db_session, 1)
    await _app(db_session, 2)
    await _move(db_session, first, "applied")

    applied = await application_service.list_applications(db_session, status="applied")
    everything = await application_service.list_applications(db_session, status=None)

    assert [a.id for a in applied] == [first]
    assert len(everything) == 2


async def test_update_and_delete_missing_application_raise_not_found(db_session: AsyncSession) -> None:
    with pytest.raises(ApplicationNotFoundError):
        await application_service.update_application(db_session, 999_999, ApplicationUpdate(notes="x"))
    with pytest.raises(ApplicationNotFoundError):
        await application_service.delete_application(db_session, 999_999)


async def test_delete_removes_application_and_its_events(db_session: AsyncSession) -> None:
    app_id = await _app(db_session)

    await application_service.delete_application(db_session, app_id)

    with pytest.raises(ApplicationNotFoundError):
        await application_service.get_application(db_session, app_id)
    assert await _event_count(db_session, app_id) == 0


async def test_funnel_counts_furthest_stage_reached_and_conversion_rates(db_session: AsyncSession) -> None:
    # 4 saved; 3 applied; 2 screening; 1 interview (later rejected); 0 offer; 1 ghosted after applying.
    a1, a2, a3, _a4 = [await _app(db_session, n) for n in range(1, 5)]
    await _move(db_session, a1, "applied", "screening", "interview", "rejected")
    await _move(db_session, a2, "applied", "screening")
    await _move(db_session, a3, "applied", "ghosted")

    funnel = await application_service.get_funnel(db_session)

    assert [(s.status, s.reached) for s in funnel.stages] == [
        ("saved", 4),
        ("applied", 3),
        ("screening", 2),
        ("interview", 1),
        ("offer", 0),
    ]
    assert [s.conversion_rate for s in funnel.stages] == [
        None,
        0.75,
        pytest.approx(2 / 3, abs=1e-3),
        0.5,
        0.0,
    ]
    assert funnel.current == {
        "saved": 1,
        "applied": 0,
        "screening": 1,
        "interview": 0,
        "offer": 0,
        "rejected": 1,
        "ghosted": 1,
    }
    assert funnel.total == 4


async def test_funnel_counts_application_created_mid_pipeline_in_earlier_stages(
    db_session: AsyncSession,
) -> None:
    # Added straight into "interview" (applied before using the app): it still passed saved/applied.
    await _app(db_session, 1, status="interview")

    funnel = await application_service.get_funnel(db_session)

    assert [s.reached for s in funnel.stages] == [1, 1, 1, 1, 0]


async def test_funnel_with_no_applications_has_zero_counts_and_no_rates(db_session: AsyncSession) -> None:
    funnel = await application_service.get_funnel(db_session)

    assert [s.reached for s in funnel.stages] == [0, 0, 0, 0, 0]
    assert all(s.conversion_rate is None for s in funnel.stages)
    assert funnel.total == 0
