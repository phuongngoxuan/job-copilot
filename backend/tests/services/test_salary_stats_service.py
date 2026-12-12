"""Unit tests for salary_stats_service (T-027a): percentiles, low-confidence flag, which JDs count."""

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PROFILE_ID, Job, Profile
from app.services import salary_stats_service
from app.services.salary_stats_service import LOW_CONFIDENCE_N, jd_salary, percentile

_counter = 0


async def _job(
    session: AsyncSession,
    *,
    level: str | None = "middle",
    salary_min: int | None = None,
    salary_max: int | None = None,
    skills: list[str] | None = None,
    ingest_status: str = "done",
) -> None:
    global _counter
    _counter += 1
    session.add(
        Job(
            source="manual",
            raw_text=f"Salary JD {_counter}",
            content_hash=f"{_counter:064d}",
            title="Developer",
            level=level,
            salary_min=salary_min,
            salary_max=salary_max,
            skills_required=skills,
            ingest_status=ingest_status,
        )
    )
    await session.flush()


async def _profile(session: AsyncSession, skills: list[str]) -> None:
    session.add(Profile(id=PROFILE_ID, skills=[{"name": s, "level": 3} for s in skills]))
    await session.flush()


# ---- percentile (pure) -----------------------------------------------------------------------


def test_percentile_interpolates_like_postgres_percentile_cont() -> None:
    values = [10, 20, 30, 40]

    assert percentile(values, 0.25) == 17.5
    assert percentile(values, 0.5) == 25
    assert percentile(values, 0.75) == 32.5


def test_percentile_is_order_independent_and_handles_one_value() -> None:
    assert percentile([40, 10, 30, 20], 0.5) == 25
    assert percentile([42], 0.25) == 42
    assert percentile([42], 0.75) == 42


def test_percentile_of_empty_list_is_an_error() -> None:
    with pytest.raises(ValueError, match="empty"):
        percentile([], 0.5)


@pytest.mark.parametrize(
    ("salary_min", "salary_max", "expected"),
    [(20, 30, 25), (20, None, 20), (None, 35, 35), (25, 25, 25), (None, None, None)],
)
def test_jd_salary_uses_midpoint_or_the_one_bound_given(
    salary_min: int | None, salary_max: int | None, expected: float | None
) -> None:
    assert jd_salary(salary_min, salary_max) == expected


# ---- get_salary ----------------------------------------------------------------------------


async def test_only_jds_with_a_concrete_salary_count(db_session: AsyncSession) -> None:
    await _job(db_session, salary_min=20, salary_max=30)  # 25
    await _job(db_session, salary_max=40)  # "up to 40" → 40
    await _job(db_session)  # "Thỏa thuận": no number → ignored
    await _job(db_session, salary_min=99, ingest_status="failed")  # extraction failed → ignored

    stats = await salary_stats_service.get_salary(db_session)

    assert stats.overall.n == 2
    assert stats.overall.p50 == 32  # median of 25 and 40 = 32.5, rounded half-even → 32


async def test_salary_bands_per_level_in_seniority_order(db_session: AsyncSession) -> None:
    for low in (10, 12, 14):
        await _job(db_session, level="junior", salary_min=low, salary_max=low)
    await _job(db_session, level="senior", salary_min=40, salary_max=60)

    stats = await salary_stats_service.get_salary(db_session)

    by_level = {b.level: b for b in stats.levels}
    assert [b.level for b in stats.levels] == ["junior", "senior"]
    assert (by_level["junior"].n, by_level["junior"].p25, by_level["junior"].p50) == (3, 11, 12)
    assert by_level["junior"].p75 == 13
    assert by_level["senior"].p50 == 50


async def test_low_confidence_below_threshold(db_session: AsyncSession) -> None:
    for i in range(LOW_CONFIDENCE_N - 1):
        await _job(db_session, level="middle", salary_min=20 + i)

    few = await salary_stats_service.get_salary(db_session)
    assert few.overall.n == LOW_CONFIDENCE_N - 1
    assert few.overall.low_confidence is True

    await _job(db_session, level="middle", salary_min=30)
    enough = await salary_stats_service.get_salary(db_session)
    assert enough.overall.n == LOW_CONFIDENCE_N
    assert enough.overall.low_confidence is False


async def test_filter_by_level_and_skill(db_session: AsyncSession) -> None:
    await _job(db_session, level="senior", salary_min=50, skills=["python", "fastapi"])
    await _job(db_session, level="senior", salary_min=40, skills=["java"])
    await _job(db_session, level="junior", salary_min=15, skills=["python"])

    stats = await salary_stats_service.get_salary(db_session, level="senior", skill=" Python ")

    assert stats.skill == "python"
    assert stats.overall.n == 1
    assert stats.overall.p50 == 50
    assert [b.level for b in stats.levels] == ["senior"]


async def test_null_level_is_grouped_and_filtered_as_unknown(db_session: AsyncSession) -> None:
    await _job(db_session, level=None, salary_min=20)
    await _job(db_session, level="unknown", salary_min=30)
    await _job(db_session, level="manager", salary_min=40)  # outside the schema (old data)
    await _job(db_session, level="senior", salary_min=60)

    everything = await salary_stats_service.get_salary(db_session)
    unknown = await salary_stats_service.get_salary(db_session, level="unknown")

    assert [(b.level, b.n) for b in everything.levels] == [("senior", 1), ("unknown", 3)]
    assert unknown.overall.n == 3


async def test_my_market_rate_counts_a_repeated_required_skill_once(db_session: AsyncSession) -> None:
    await _profile(db_session, ["python"])
    # Unique required = {python, go}: 1/2 = 50 % → counts. Counting the repeat would give 2/3.
    await _job(db_session, salary_min=30, skills=["python", "python", "go"])
    # Unique {go, rust, python}: 1/3 → does not count, even with python listed twice.
    await _job(db_session, salary_min=50, skills=["go", "rust", "python", "python"])

    rate = await salary_stats_service.get_my_market_rate(db_session, level="middle")

    assert rate.n == 1
    assert rate.p50 == 30


async def test_no_data_gives_empty_band(db_session: AsyncSession) -> None:
    stats = await salary_stats_service.get_salary(db_session)

    assert stats.overall.n == 0
    assert stats.overall.p25 is None
    assert stats.overall.p50 is None
    assert stats.overall.p75 is None
    assert stats.overall.low_confidence is True
    assert stats.levels == []


# ---- get_my_market_rate --------------------------------------------------------------------


async def test_my_market_rate_keeps_jds_matching_half_their_required_skills(
    db_session: AsyncSession,
) -> None:
    await _profile(db_session, ["python", "fastapi", "react"])
    await _job(db_session, salary_min=30, skills=["python", "fastapi", "docker", "aws"])  # 2/4 ✓
    await _job(db_session, salary_min=40, skills=["python", "go", "k8s"])  # 1/3 ✗
    await _job(db_session, salary_min=20, skills=["react"])  # 1/1 ✓
    await _job(db_session, salary_min=90, skills=[])  # no skills listed → cannot judge ✗
    await _job(db_session, level="senior", salary_min=80, skills=["python"])  # other level ✗

    rate = await salary_stats_service.get_my_market_rate(db_session, level="middle")

    assert rate.level == "middle"
    assert rate.profile_skills == 3
    assert rate.n == 2
    assert (rate.p25, rate.p50, rate.p75) == (22, 25, 28)  # 22.5 / 27.5 → half-even
    assert rate.low_confidence is True


async def test_my_market_rate_without_level_uses_every_level(db_session: AsyncSession) -> None:
    await _profile(db_session, ["python"])
    await _job(db_session, level="junior", salary_min=15, skills=["python"])
    await _job(db_session, level="senior", salary_min=55, skills=["python"])

    rate = await salary_stats_service.get_my_market_rate(db_session)

    assert rate.level is None
    assert rate.n == 2


async def test_my_market_rate_with_empty_profile_is_empty(db_session: AsyncSession) -> None:
    await _job(db_session, salary_min=30, skills=["python"])

    rate = await salary_stats_service.get_my_market_rate(db_session, level="middle")

    assert rate.profile_skills == 0
    assert rate.n == 0
    assert rate.p50 is None
    assert rate.low_confidence is True
