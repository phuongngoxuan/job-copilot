"""Unit tests for kpi_service (T-028a): known seed data → known KPI numbers (design.md 16).

"today" is pinned to Thursday 2026-12-10; with the default 8 weeks the window starts Monday
2026-10-19 and the last bucket is the week of Monday 2026-12-07.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PROFILE_ID, AiCall, Application, ApplicationEvent, Job, JobStatusEvent, Profile
from app.schemas.kpi import KpiItem, Kpis
from app.services import kpi_service

VN = timezone(timedelta(hours=7))
TODAY = date(2026, 12, 10)
THIS_WEEK = date(2026, 12, 7)

_counter = 0


def _at(day: date, hour: int = 10, minute: int = 0, second: int = 0) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, second, tzinfo=VN)


async def _job(
    session: AsyncSession,
    created_at: datetime,
    *,
    source: str = "manual",
    final_score: int | None = None,
    salary: int | None = None,
    skills: list[str] | None = None,
) -> Job:
    global _counter
    _counter += 1
    job = Job(
        source=source,
        raw_text=f"KPI JD {_counter}",
        content_hash=f"k{_counter:063d}",
        final_score=final_score,
        salary_min=salary,
        salary_max=salary,
        skills_required=skills,
        ingest_status="done",
        created_at=created_at,
    )
    session.add(job)
    await session.flush()
    return job


async def _decide(
    session: AsyncSession,
    job: Job,
    at: datetime,
    to_status: str = "saved",
    *,
    from_status: str = "new",
    suggested_apply: bool | None = None,
) -> None:
    session.add(
        JobStatusEvent(
            job_id=job.id,
            from_status=from_status,
            to_status=to_status,
            suggested_apply=suggested_apply,
            created_at=at,
        )
    )
    await session.flush()


async def _application(session: AsyncSession, job: Job, statuses: list[str]) -> None:
    """An application whose history went through `statuses` in order (last = current)."""
    application = Application(job_id=job.id, status=statuses[-1])
    previous: str | None = None
    for status in statuses:
        application.events.append(ApplicationEvent(from_status=previous, to_status=status))
        previous = status
    session.add(application)
    await session.flush()


async def _kpis(session: AsyncSession, weeks: int = 8) -> dict[str, KpiItem]:
    result: Kpis = await kpi_service.get_kpis(session, weeks=weeks, today=TODAY)
    return {item.key: item for item in result.items}


async def test_every_design_kpi_has_a_value_or_a_reason(db_session: AsyncSession) -> None:
    items = await _kpis(db_session)

    assert list(items) == [f"U{i}" for i in range(1, 13)]
    for item in items.values():
        assert (item.value is None) == (item.reason is not None), item.key
    # Data the app does not collect yet (eval, mock interview…) says so instead of showing 0.
    assert {k for k, i in items.items() if i.reason == "not_tracked"} == {"U4", "U7", "U9", "U12"}
    assert {k for k, i in items.items() if i.reason == "insufficient_data"} == {"U1", "U2", "U3", "U6", "U11"}
    # Zero is a real answer for these: no active day, no money spent, no salary data point.
    assert (items["U5"].value, items["U10"].value, items["U8"].value) == (0, 0, 0)


async def test_weeks_list_covers_the_window(db_session: AsyncSession) -> None:
    result = await kpi_service.get_kpis(db_session, weeks=8, today=TODAY)

    assert result.weeks[0] == date(2026, 10, 19)
    assert result.weeks[-1] == THIS_WEEK
    assert len(result.weeks) == 8


async def test_triage_time_is_median_of_first_decisions(db_session: AsyncSession) -> None:
    for minutes in (1, 2, 3, 4, 5):
        job = await _job(db_session, _at(TODAY, 9))
        await _decide(db_session, job, _at(TODAY, 9, minutes))
        if minutes == 1:
            # A later change of mind is not the triage decision and must not be timed.
            await _decide(db_session, job, _at(TODAY, 18), "ignored", from_status="saved")

    item = (await _kpis(db_session))["U1"]

    assert item.value == 180
    assert item.sample_size == 5
    assert item.unit == "seconds"
    assert item.weekly[-1] == 180
    assert item.weekly[0] is None


async def test_triage_time_below_min_sample_is_insufficient(db_session: AsyncSession) -> None:
    for minutes in (1, 2):
        job = await _job(db_session, _at(TODAY, 9))
        await _decide(db_session, job, _at(TODAY, 9, minutes))

    item = (await _kpis(db_session))["U1"]

    assert item.value is None
    assert item.reason == "insufficient_data"
    assert item.sample_size == 2
    # The sparkline still shows what exists.
    assert item.weekly[-1] == 90


async def test_suggestion_agreement(db_session: AsyncSession) -> None:
    decisions = [("saved", True), ("saved", True), ("ignored", False), ("ignored", False), ("saved", False)]
    for to_status, suggested in decisions:
        job = await _job(db_session, _at(TODAY, 8))
        await _decide(db_session, job, _at(TODAY, 9), to_status, suggested_apply=suggested)
    # Decided without a suggestion → not part of the agreement rate.
    job = await _job(db_session, _at(TODAY, 8))
    await _decide(db_session, job, _at(TODAY, 9), "ignored")

    item = (await _kpis(db_session))["U2"]

    assert item.value == 0.8
    assert item.sample_size == 5
    assert item.met is True


async def test_suggestion_agreement_counts_only_first_decision_per_jd(db_session: AsyncSession) -> None:
    for _ in range(4):
        job = await _job(db_session, _at(TODAY, 8))
        await _decide(db_session, job, _at(TODAY, 9), "saved", suggested_apply=True)
    # Agreed, undone (saved → new), then re-decided against the suggestion: one JD, one decision.
    job = await _job(db_session, _at(TODAY, 8))
    await _decide(db_session, job, _at(TODAY, 9), "saved", suggested_apply=True)
    await _decide(db_session, job, _at(TODAY, 9, 1), "new", from_status="saved", suggested_apply=True)
    await _decide(db_session, job, _at(TODAY, 9, 2), "ignored", suggested_apply=True)

    item = (await _kpis(db_session))["U2"]

    assert item.sample_size == 5
    assert item.value == 1.0


async def test_missed_good_jobs_share(db_session: AsyncSession) -> None:
    for score in (40, 70, 80, 90, 60):
        job = await _job(db_session, _at(TODAY), final_score=score)
        await _application(db_session, job, ["saved", "applied"])
    # Rejected after applying still counts as applied.
    job = await _job(db_session, _at(TODAY), final_score=30)
    await _application(db_session, job, ["applied", "rejected"])
    # Saved but never applied → not counted, however low the score.
    job = await _job(db_session, _at(TODAY), final_score=10)
    await _application(db_session, job, ["saved"])

    item = (await _kpis(db_session))["U3"]

    assert item.sample_size == 6
    assert item.value == round(2 / 6, 4)
    assert item.lower_is_better is True
    assert item.met is False


async def test_active_days_counts_distinct_days_of_user_actions(db_session: AsyncSession) -> None:
    job = await _job(db_session, _at(TODAY, 9))
    await _job(db_session, _at(TODAY, 20))  # same day → still one day
    await _decide(db_session, job, _at(TODAY - timedelta(days=1)))
    await _job(db_session, _at(TODAY - timedelta(days=6)))
    # Arrived by email (T-045) without the user opening the app → not a sign of use.
    await _job(db_session, _at(TODAY - timedelta(days=2)), source="linkedin_email")
    # 7 days ago: outside "the last 7 days" but inside an earlier weekly bucket.
    await _job(db_session, _at(TODAY - timedelta(days=7)))

    item = (await _kpis(db_session))["U5"]

    assert item.value == 3
    assert item.met is False
    assert item.weekly[-1] == 2  # Wed 9 and Thu 10 Dec
    assert item.weekly[-2] == 2  # Thu 3 and Fri 4 Dec


async def test_active_days_counts_url_jobs_and_application_moves(db_session: AsyncSession) -> None:
    await _job(db_session, _at(TODAY - timedelta(days=1)), source="url")
    job = await _job(db_session, _at(TODAY - timedelta(days=30)))
    # A day on which the user only dragged a Kanban card still counts as a day of use.
    db_session.add(
        Application(
            job_id=job.id,
            status="applied",
            events=[
                ApplicationEvent(
                    from_status=None, to_status="applied", created_at=_at(TODAY - timedelta(days=3))
                )
            ],
        )
    )
    await db_session.flush()

    item = (await _kpis(db_session))["U5"]

    assert item.value == 2


async def test_vietnam_midnight_decides_month_and_week(db_session: AsyncSession) -> None:
    # 00:30 on 1 Dec in Hà Nội is still 30 Nov in UTC: it belongs to December and to the week of
    # Mon 30 Nov. Sunday 6 Dec 23:30 in Hà Nội is still that same week, not the week of 7 Dec.
    for at, cost in ((_at(date(2026, 12, 1), 0, 30), "1.0"), (_at(date(2026, 12, 6), 23, 30), "2.0")):
        db_session.add(
            AiCall(task="extract_jd", model="m", success=True, cost_usd=Decimal(cost), created_at=at)
        )
    await db_session.flush()

    item = (await _kpis(db_session))["U10"]

    assert item.value == 3.0
    assert item.weekly[-2] == 3.0
    assert item.weekly[-1] == 0


async def test_contact_rate_from_funnel(db_session: AsyncSession) -> None:
    for statuses in (
        ["applied"],
        ["applied"],
        ["applied"],
        ["applied", "rejected"],
        ["applied", "screening"],
    ):
        job = await _job(db_session, _at(TODAY))
        await _application(db_session, job, statuses)

    item = (await _kpis(db_session))["U6"]

    assert item.sample_size == 5
    assert item.value == 0.2
    assert item.met is True


async def test_ai_cost_this_month(db_session: AsyncSession) -> None:
    for day, cost in ((date(2026, 12, 1), "0.5"), (TODAY, "1.0"), (date(2026, 11, 30), "2.0")):
        db_session.add(
            AiCall(task="extract_jd", model="m", success=True, cost_usd=Decimal(cost), created_at=_at(day))
        )
    await db_session.flush()

    item = (await _kpis(db_session))["U10"]

    assert item.value == 1.5
    assert item.met is True
    assert item.weekly[-1] == 1.0
    assert item.weekly[-2] == 2.5
    assert item.weekly[0] == 0


async def test_extract_latency_median_of_successful_extractions(db_session: AsyncSession) -> None:
    for ms in (2000, 3000, 4000, 5000, 6000):
        db_session.add(
            AiCall(task="extract_jd", model="m", success=True, latency_ms=ms, created_at=_at(TODAY))
        )
    db_session.add(
        AiCall(task="extract_jd", model="m", success=False, latency_ms=99_000, created_at=_at(TODAY))
    )
    db_session.add(
        AiCall(task="fit_analysis", model="m", success=True, latency_ms=99_000, created_at=_at(TODAY))
    )
    await db_session.flush()

    item = (await _kpis(db_session))["U11"]

    assert item.value == 4.0
    assert item.sample_size == 5
    assert item.met is True


async def test_market_rate_sample_size(db_session: AsyncSession) -> None:
    db_session.add(Profile(id=PROFILE_ID, skills=[{"name": "python", "level": 3}]))
    await _job(db_session, _at(TODAY), salary=30, skills=["python"])
    await _job(db_session, _at(TODAY), salary=40, skills=["java"])

    item = (await _kpis(db_session))["U8"]

    assert item.value == 1
    assert item.target == 30
    assert item.met is False
