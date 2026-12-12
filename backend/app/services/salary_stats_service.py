"""Market salary bands and "your market rate" (T-027a) — the data behind ui-spec 4.7.

Salaries are already million VND/month ints in the DB (USD converted by code at ingest), so
nothing here converts currency. Rules:
- Only JDs whose extraction succeeded and that state a number count. "Thỏa thuận" has no number;
  counting it as 0 or skipping it silently are both wrong, so it is simply not a data point.
- One number per JD: the midpoint of min–max, or the one bound given ("Up to 40" → 40). Using
  both bounds as two points would let a JD with a range weigh twice as much as one without.
- Percentiles are computed in Python, not with Postgres percentile_cont: the my-market-rate
  filter (skill overlap ratio) is per-JD Python logic anyway, and one pure function is easy to
  unit-test and explain. Data is one user's JDs (hundreds), so loading them is cheap.
- No time window: salary data is sparse (most JDs say "Thỏa thuận"), cutting to 8 weeks would
  leave almost every band low-confidence.
"""

import logging
import math
from collections.abc import Sequence
from typing import Any, get_args

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.schemas import Level
from app.db.models import Job
from app.schemas.stats import MyMarketRate, SalaryBand, SalaryStats
from app.services import profile_service
from app.services.skill_normalizer import normalize_one

logger = logging.getLogger(__name__)

# ui-spec 4.7: fewer JDs than this → "ít dữ liệu" warning.
LOW_CONFIDENCE_N = 15
# A JD is "a job like yours" when you have at least half of the skills it requires. Measured
# against the JD's list, not the profile's: a profile of 20 skills would otherwise match nothing.
MIN_SKILL_MATCH = 0.5
# Seniority order for the chart, read from the extraction schema so a new level is not dropped.
LEVELS: tuple[str, ...] = get_args(Level)


def percentile(values: Sequence[float], q: float) -> float:
    """Linear-interpolation percentile (same definition as Postgres percentile_cont / numpy).

    Position q·(n−1) in the sorted list; between two values, take the weighted mix. With
    [10, 20, 30, 40] the P25 is 17.5 — a value "a quarter of the way" that need not be in the data.
    """
    if not values:
        raise ValueError("percentile of an empty list")
    ordered = sorted(values)
    pos = q * (len(ordered) - 1)
    lower = math.floor(pos)
    upper = math.ceil(pos)
    return ordered[lower] + (ordered[upper] - ordered[lower]) * (pos - lower)


def jd_salary(salary_min: int | None, salary_max: int | None) -> float | None:
    """The one number a JD contributes: range midpoint, else whichever bound exists."""
    if salary_min is not None and salary_max is not None:
        return (salary_min + salary_max) / 2
    if salary_min is not None:
        return float(salary_min)
    if salary_max is not None:
        return float(salary_max)
    return None


def salary_band(values: Sequence[float], level: str | None) -> SalaryBand:
    if not values:
        return SalaryBand(level=level, n=0, p25=None, p50=None, p75=None, low_confidence=True)
    # Whole million VND: the source data is whole millions, a decimal would be false precision.
    # round() is half-to-even (22.5 → 22, 27.5 → 28); either way it is < 1 million off.
    p25, p50, p75 = (round(percentile(values, q)) for q in (0.25, 0.5, 0.75))
    return SalaryBand(
        level=level, n=len(values), p25=p25, p50=p50, p75=p75, low_confidence=len(values) < LOW_CONFIDENCE_N
    )


async def get_salary(
    session: AsyncSession, *, level: str | None = None, skill: str | None = None
) -> SalaryStats:
    """Salary bands overall and per level, optionally only JDs at `level` / requiring `skill`."""
    skill_name = normalize_one(skill) if skill else None
    filters = _salary_filters(level)
    if skill_name:
        # `@>` rather than `= ANY(...)`: it can use the GIN index on skills_required.
        filters.append(Job.skills_required.contains([skill_name]))
    rows = await session.execute(select(Job.level, Job.salary_min, Job.salary_max).where(*filters))

    by_level: dict[str, list[float]] = {}
    for jd_level, low, high in rows.all():
        value = jd_salary(low, high)
        if value is not None:
            # A level outside the schema (old data) is shown as unknown, same as stats_service.
            key = jd_level if jd_level in LEVELS else "unknown"
            by_level.setdefault(key, []).append(value)

    everything = [v for values in by_level.values() for v in values]
    levels = [salary_band(by_level[name], name) for name in LEVELS if name in by_level]
    return SalaryStats(skill=skill_name or None, overall=salary_band(everything, None), levels=levels)


async def get_my_market_rate(session: AsyncSession, *, level: str | None = None) -> MyMarketRate:
    """Salary band of JDs at `level` (all levels if None) where the user has ≥ half the skills.

    The level is a parameter rather than read from the profile because the profile has no level
    field (design 6.1); the UI lets the user pick the level they are aiming for.
    """
    profile = await profile_service.get_profile(session)
    owned = {s.name for s in profile.skills}
    values: list[float] = []
    if owned:
        rows = await session.execute(
            select(Job.skills_required, Job.salary_min, Job.salary_max).where(*_salary_filters(level))
        )
        for required, low, high in rows.all():
            value = jd_salary(low, high)
            if value is not None and _skill_match(required or [], owned) >= MIN_SKILL_MATCH:
                values.append(value)

    band = salary_band(values, level)
    return MyMarketRate(**band.model_dump(), profile_skills=len(owned), min_skill_match=MIN_SKILL_MATCH)


def _salary_filters(level: str | None) -> list[Any]:
    filters: list[Any] = [
        Job.ingest_status == "done",
        (Job.salary_min.is_not(None)) | (Job.salary_max.is_not(None)),
    ]
    if level == "unknown":
        # Same rule as the grouping in get_salary (NULL or any value outside LEVELS → unknown),
        # so the "unknown" bar and ?level=unknown always show the same n.
        known = [name for name in LEVELS if name != "unknown"]
        filters.append(Job.level.is_(None) | Job.level.not_in(known))
    elif level:
        filters.append(Job.level == level)
    return filters


def _skill_match(required: Sequence[str], owned: set[str]) -> float:
    """Share of the JD's required skills the user has. A JD listing no skills cannot be judged → 0."""
    unique = set(required)
    if not unique:
        return 0.0
    return len(unique & owned) / len(unique)
