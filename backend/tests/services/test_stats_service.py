"""Unit tests for stats_service (T-026a): known seed data → known numbers.

"today" is pinned to Thursday 2026-12-10, so with weeks=2 the window is the Vietnam-time weeks
starting Mon 2026-11-30 and Mon 2026-12-07.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PROFILE_ID, AiCall, Job, Profile
from app.services import stats_service

VN = timezone(timedelta(hours=7))
TODAY = date(2026, 12, 10)
WEEK_1 = date(2026, 11, 30)
WEEK_2 = date(2026, 12, 7)

_counter = 0


def _at(day: date, hour: int = 10, minute: int = 0) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=VN)


async def _job(
    session: AsyncSession,
    created_at: datetime,
    skills: list[str] | None,
    *,
    title: str = "Developer",
    work_mode: str | None = None,
    company_type: str | None = None,
    final_score: int | None = None,
    ingest_status: str = "done",
) -> None:
    global _counter
    _counter += 1
    session.add(
        Job(
            source="manual",
            raw_text=f"JD {_counter}",
            content_hash=f"{_counter:064d}",
            title=title,
            skills_required=skills,
            work_mode=work_mode,
            company_type=company_type,
            final_score=final_score,
            ingest_status=ingest_status,
            created_at=created_at,
        )
    )
    await session.flush()


async def _seed(session: AsyncSession) -> None:
    """4 JDs in the 2-week window, 1 older, 1 whose extraction failed (never counted)."""
    await _job(
        session,
        # Monday 00:30 in Vietnam = Sunday 17:30 UTC: must land in WEEK_2, not WEEK_1.
        _at(WEEK_2, 0, 30),
        ["python", "fastapi", "docker"],
        title="Python Backend Developer",
        work_mode="hybrid",
        company_type="product",
        final_score=80,
    )
    await _job(
        session,
        _at(WEEK_2 + timedelta(days=2)),
        ["python", "react"],
        title="Fullstack Developer",
        work_mode="remote",
        company_type="outsource",
        final_score=70,
    )
    await _job(
        session,
        # Sunday 23:30 in Vietnam: still WEEK_1 even though it is already Monday in some zones.
        _at(WEEK_2 - timedelta(days=1), 23, 30),
        ["python", "docker"],
        title="Backend Engineer",
        work_mode="onsite",
        company_type="product",
        final_score=40,
    )
    await _job(session, _at(WEEK_1), ["react"], title="Frontend Developer")
    await _job(session, _at(date(2026, 11, 20)), ["python", "go"], title="Go Backend")
    await _job(session, _at(WEEK_2), None, ingest_status="failed")


async def _profile(session: AsyncSession, *skills: str) -> None:
    session.add(Profile(id=PROFILE_ID, skills=[{"name": s, "level": 3} for s in skills]))
    await session.flush()


# ---- top skills ---------------------------------------------------------------------------------


async def test_skills_counts_share_and_owned_flag(db_session: AsyncSession) -> None:
    await _seed(db_session)
    await _profile(db_session, "python")

    stats = await stats_service.get_skills(db_session, weeks=2, today=TODAY)

    assert stats.since == WEEK_1
    assert stats.total_jobs == 4
    assert [(s.skill, s.count, s.share, s.owned) for s in stats.skills] == [
        ("python", 3, 0.75, True),
        ("docker", 2, 0.5, False),
        ("react", 2, 0.5, False),
        ("fastapi", 1, 0.25, False),
    ]


async def test_skills_window_grows_with_weeks(db_session: AsyncSession) -> None:
    await _seed(db_session)

    stats = await stats_service.get_skills(db_session, weeks=4, today=TODAY)

    assert stats.since == date(2026, 11, 16)
    assert stats.total_jobs == 5
    assert {s.skill: s.count for s in stats.skills}["go"] == 1


async def test_skills_role_filters_on_title_case_insensitive(db_session: AsyncSession) -> None:
    await _seed(db_session)

    stats = await stats_service.get_skills(db_session, weeks=2, role="BACKEND", today=TODAY)

    assert stats.total_jobs == 2
    assert [(s.skill, s.count) for s in stats.skills] == [("docker", 2), ("python", 2), ("fastapi", 1)]


async def test_skills_role_wildcards_are_literal(db_session: AsyncSession) -> None:
    await _seed(db_session)

    stats = await stats_service.get_skills(db_session, weeks=2, role="%", today=TODAY)

    assert stats.total_jobs == 0


async def test_skills_limit(db_session: AsyncSession) -> None:
    await _seed(db_session)

    stats = await stats_service.get_skills(db_session, weeks=2, limit=2, today=TODAY)

    assert [s.skill for s in stats.skills] == ["python", "docker"]


async def test_skills_empty_database(db_session: AsyncSession) -> None:
    stats = await stats_service.get_skills(db_session, weeks=8, today=TODAY)

    assert stats.total_jobs == 0
    assert stats.skills == []


# ---- trend --------------------------------------------------------------------------------------


async def test_trend_per_week_with_normalized_skill_names(db_session: AsyncSession) -> None:
    await _seed(db_session)

    trend = await stats_service.get_skill_trend(
        db_session, skills=["Python", "ReactJS"], weeks=2, today=TODAY
    )

    assert trend.weeks == [WEEK_1, WEEK_2]
    assert trend.totals == [2, 2]
    assert [(s.skill, s.counts, s.shares) for s in trend.series] == [
        ("python", [1, 2], [0.5, 1.0]),
        ("react", [1, 1], [0.5, 0.5]),
    ]


async def test_trend_week_without_jds_has_none_share(db_session: AsyncSession) -> None:
    await _seed(db_session)

    trend = await stats_service.get_skill_trend(db_session, skills=["python"], weeks=3, today=TODAY)

    assert trend.weeks == [date(2026, 11, 23), WEEK_1, WEEK_2]
    assert trend.totals == [0, 2, 2]
    assert trend.series[0].counts == [0, 1, 2]
    assert trend.series[0].shares == [None, 0.5, 1.0]


async def test_trend_duplicate_aliases_collapse_to_one_series(db_session: AsyncSession) -> None:
    trend = await stats_service.get_skill_trend(db_session, skills=["react", "ReactJS"], weeks=1, today=TODAY)

    assert [s.skill for s in trend.series] == ["react"]


async def test_trend_blank_skill_names_are_dropped(db_session: AsyncSession) -> None:
    trend = await stats_service.get_skill_trend(db_session, skills=[" ", "python"], weeks=1, today=TODAY)

    assert [s.skill for s in trend.series] == ["python"]


# ---- work mode / company type ------------------------------------------------------------------


async def test_work_mode_lists_every_value_with_null_as_unknown(db_session: AsyncSession) -> None:
    await _seed(db_session)

    stats = await stats_service.get_work_mode(db_session, weeks=2, today=TODAY)

    assert stats.total_jobs == 4
    assert [(i.value, i.count, i.share) for i in stats.items] == [
        ("onsite", 1, 0.25),
        ("hybrid", 1, 0.25),
        ("remote", 1, 0.25),
        ("unknown", 1, 0.25),
    ]


async def test_company_type_includes_zero_values(db_session: AsyncSession) -> None:
    await _seed(db_session)

    stats = await stats_service.get_company_type(db_session, weeks=2, today=TODAY)

    assert [(i.value, i.count) for i in stats.items] == [
        ("product", 2),
        ("outsource", 1),
        ("startup", 0),
        ("bank", 0),
        ("unknown", 1),
    ]


async def test_company_type_empty_database_has_zero_shares(db_session: AsyncSession) -> None:
    stats = await stats_service.get_company_type(db_session, weeks=2, today=TODAY)

    assert stats.total_jobs == 0
    assert all(i.count == 0 and i.share == 0 for i in stats.items)


# ---- learn next ---------------------------------------------------------------------------------


async def test_learn_next_skips_owned_skills_and_reports_high_score_share(db_session: AsyncSession) -> None:
    await _seed(db_session)
    await _profile(db_session, "python")

    result = await stats_service.get_learn_next(db_session, weeks=2, today=TODAY)

    assert result.high_score_jobs == 2  # final_score 80 and 70; 40 and NULL are below 65
    assert [(i.skill, i.count, i.share, i.high_score_share) for i in result.items] == [
        ("docker", 2, 0.5, 0.5),
        ("react", 2, 0.5, 0.5),
        ("fastapi", 1, 0.25, 0.5),
    ]


async def test_learn_next_without_profile_considers_every_skill(db_session: AsyncSession) -> None:
    await _seed(db_session)

    result = await stats_service.get_learn_next(db_session, weeks=2, today=TODAY)

    assert [i.skill for i in result.items] == ["python", "docker", "react"]
    assert result.items[0].high_score_share == 1.0


async def test_learn_next_without_scored_jds_has_none_high_score_share(db_session: AsyncSession) -> None:
    await _job(db_session, _at(WEEK_2), ["rust"])

    result = await stats_service.get_learn_next(db_session, weeks=1, today=TODAY)

    assert result.high_score_jobs == 0
    assert [(i.skill, i.high_score_share) for i in result.items] == [("rust", None)]


# ---- AI cost ------------------------------------------------------------------------------------


def _call(created_at: datetime, cost: str, task: str = "extract_jd", *, success: bool = True) -> AiCall:
    return AiCall(task=task, model="m", cost_usd=Decimal(cost), success=success, created_at=created_at)


async def test_ai_cost_by_vietnam_day_and_task(db_session: AsyncSession) -> None:
    db_session.add_all(
        [
            _call(_at(TODAY), "0.01"),
            _call(_at(TODAY, 11), "0.02", success=False),
            # 23:30 Dec 8 in Vietnam is 16:30 UTC — still Dec 8.
            _call(_at(date(2026, 12, 8), 23, 30), "0.005", "fit_analysis"),
            _call(_at(date(2026, 12, 7)), "1.0"),  # outside a 3-day window
        ]
    )
    await db_session.flush()

    cost = await stats_service.get_ai_cost(db_session, days=3, today=TODAY)

    assert cost.days == 3
    assert cost.total_calls == 3
    assert cost.total_usd == 0.035
    assert [(d.date, d.calls, d.failed, d.cost_usd) for d in cost.by_day] == [
        (date(2026, 12, 8), 1, 0, 0.005),
        (date(2026, 12, 9), 0, 0, 0.0),
        (TODAY, 2, 1, 0.03),
    ]
    assert [(t.task, t.calls, t.cost_usd) for t in cost.by_task] == [
        ("extract_jd", 2, 0.03),
        ("fit_analysis", 1, 0.005),
    ]


async def test_ai_cost_empty(db_session: AsyncSession) -> None:
    cost = await stats_service.get_ai_cost(db_session, days=2, today=TODAY)

    assert cost.total_usd == 0
    assert [d.calls for d in cost.by_day] == [0, 0]
    assert cost.by_task == []
