"""Unit tests for today_service (T-028b): the 4 KPI cards of the "Hôm nay" page.

"today" is pinned to Thursday 2026-12-10 (Vietnam); its week starts Monday 2026-12-07.
"""

from datetime import date, datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Application, Job
from app.services import today_service

VN = timezone(timedelta(hours=7))
TODAY = date(2026, 12, 10)

_counter = 0


def _at(day: date, hour: int = 10, minute: int = 0) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=VN)


async def _job(
    session: AsyncSession,
    created_at: datetime,
    *,
    final_score: int | None = None,
    status: str = "new",
) -> Job:
    global _counter
    _counter += 1
    job = Job(
        source="manual",
        raw_text=f"Today JD {_counter}",
        content_hash=f"t{_counter:063d}",
        final_score=final_score,
        status=status,
        ingest_status="done",
        created_at=created_at,
    )
    session.add(job)
    await session.flush()
    return job


async def _application(
    session: AsyncSession,
    status: str,
    *,
    applied_at: date | None = None,
    next_date: date | None = None,
) -> None:
    job = await _job(session, _at(TODAY - timedelta(days=30)))
    session.add(Application(job_id=job.id, status=status, applied_at=applied_at, next_date=next_date))
    await session.flush()


async def test_empty_database_gives_zero_counts_and_the_weekly_target(db_session: AsyncSession) -> None:
    summary = await today_service.get_today(db_session, today=TODAY)

    assert summary.today == TODAY
    assert summary.new_since_yesterday == 0
    assert summary.very_good == 0
    assert summary.upcoming_interviews == 0
    assert summary.applied_this_week == 0
    assert summary.apply_target_week == today_service.APPLY_TARGET_WEEK


async def test_new_since_yesterday_starts_at_yesterday_midnight_vietnam_time(
    db_session: AsyncSession,
) -> None:
    yesterday = TODAY - timedelta(days=1)
    await _job(db_session, _at(yesterday, 0, 0))  # first minute of yesterday: counted
    await _job(db_session, _at(TODAY, 8))  # this morning: counted
    # 23:59 the day before yesterday in Vietnam (16:59 UTC) — a UTC-date bug would count it.
    await _job(db_session, _at(yesterday - timedelta(days=1), 23, 59))

    summary = await today_service.get_today(db_session, today=TODAY)

    assert summary.new_since_yesterday == 2


async def test_new_since_yesterday_ignores_jobs_dated_after_today(db_session: AsyncSession) -> None:
    await _job(db_session, _at(TODAY + timedelta(days=1)))

    summary = await today_service.get_today(db_session, today=TODAY)

    assert summary.new_since_yesterday == 0


async def test_very_good_counts_untriaged_jobs_scoring_80_or_more(db_session: AsyncSession) -> None:
    old = _at(TODAY - timedelta(days=20))
    await _job(db_session, old, final_score=80)  # boundary: counted
    await _job(db_session, old, final_score=95)
    await _job(db_session, old, final_score=79)  # below
    await _job(db_session, old, final_score=None)  # not scored yet
    await _job(db_session, old, final_score=90, status="saved")  # already decided

    summary = await today_service.get_today(db_session, today=TODAY)

    assert summary.very_good == 2


async def test_upcoming_interviews_are_interviews_dated_today_or_later(db_session: AsyncSession) -> None:
    await _application(db_session, "interview", next_date=TODAY)
    await _application(db_session, "interview", next_date=TODAY + timedelta(days=12))
    await _application(db_session, "interview", next_date=TODAY - timedelta(days=1))  # past
    await _application(db_session, "interview", next_date=None)  # no date set
    await _application(db_session, "screening", next_date=TODAY + timedelta(days=1))  # not an interview

    summary = await today_service.get_today(db_session, today=TODAY)

    assert summary.upcoming_interviews == 2


async def test_applied_this_week_uses_the_monday_to_sunday_vietnam_week(db_session: AsyncSession) -> None:
    monday = date(2026, 12, 7)
    await _application(db_session, "applied", applied_at=monday)
    await _application(db_session, "rejected", applied_at=TODAY)  # rejected later still counts
    await _application(db_session, "applied", applied_at=monday - timedelta(days=1))  # last Sunday
    await _application(db_session, "saved")  # never applied

    summary = await today_service.get_today(db_session, today=TODAY)

    assert summary.applied_this_week == 2
