"""Market statistics over the collected JDs, and AI cost (T-026a) — the data behind ui-spec 4.6.

Two rules shape every query here:
- Only JDs whose extraction succeeded (`ingest_status = 'done'`) count. A failed JD has no
  skills/work mode, so counting it would quietly drag every percentage down.
- Weeks and days are Vietnam calendar weeks/days, computed in Postgres with the
  Asia/Ho_Chi_Minh zone. Bucketing in UTC would put a JD saved Monday 06:00 in Hà Nội into the
  previous week (it is still Sunday 23:00 UTC).
"""

import logging
from collections.abc import Sequence
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, get_args

from sqlalchemy import ColumnElement, Date, cast, desc, distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.schemas import CompanyType, WorkMode
from app.db.models import AiCall, Job
from app.schemas.stats import (
    AiCost,
    AiCostDay,
    AiCostTask,
    CategoryCount,
    CategoryStats,
    LearnNext,
    LearnNextItem,
    SkillsStats,
    SkillStat,
    SkillTrend,
    SkillTrendSeries,
)
from app.services import profile_service
from app.services.skill_normalizer import normalize_one

logger = logging.getLogger(__name__)

VN_TZ_NAME = "Asia/Ho_Chi_Minh"
# Fixed offset for "today" in Python: Vietnam has no DST, and zoneinfo would need the tzdata
# package on Windows just to learn the same +7.
_VN_TZ = timezone(timedelta(hours=7))

TOP_SKILLS = 20
LEARN_NEXT_COUNT = 3
# "JDs worth applying to" for the learn-next card (ui-spec 4.6: score ≥ 65).
HIGH_SCORE = 65
# Read from the extraction schema so a value added there shows up as its own chart slice
# instead of silently being folded into "unknown".
WORK_MODES: tuple[str, ...] = get_args(WorkMode)
COMPANY_TYPES: tuple[str, ...] = get_args(CompanyType)


def vn_today() -> date:
    return datetime.now(_VN_TZ).date()


def window_start(weeks: int, today: date) -> date:
    """Monday of the first week when the window is the last `weeks` calendar weeks incl. this one.

    Whole weeks rather than "today minus 7×N days": the trend chart buckets by week, and a
    window starting mid-week would make its first bucket look like a sudden dip.
    """
    this_monday = today - timedelta(days=today.weekday())
    return this_monday - timedelta(weeks=weeks - 1)


async def get_skills(
    session: AsyncSession,
    *,
    weeks: int,
    role: str | None = None,
    limit: int = TOP_SKILLS,
    today: date | None = None,
) -> SkillsStats:
    """Most-required skills in the window, as a share of its JDs, flagged if the user has them."""
    end = today or vn_today()
    since = window_start(weeks, end)
    filters = _job_filters(since, end, role)
    total = await _count_jobs(session, filters)
    owned = await _owned_skills(session)
    counts = await _skill_counts(session, filters, limit=limit)
    skills = [SkillStat(skill=s, count=n, share=_share(n, total), owned=s in owned) for s, n in counts]
    return SkillsStats(weeks=weeks, since=since, total_jobs=total, skills=skills)


async def get_skill_trend(
    session: AsyncSession,
    *,
    skills: Sequence[str],
    weeks: int,
    role: str | None = None,
    today: date | None = None,
) -> SkillTrend:
    """Per-week count and share of JDs requiring each skill (names normalized, duplicates merged)."""
    end = today or vn_today()
    since = window_start(weeks, end)
    # Blank names dropped: "?skills= " would otherwise produce an all-zero series called "".
    names = [n for n in dict.fromkeys(normalize_one(s) for s in skills) if n]
    filters = _job_filters(since, end, role)
    week = cast(func.date_trunc("week", _vn_local(Job.created_at)), Date).label("week")

    total_rows = await session.execute(select(week, func.count()).where(*filters).group_by(week))
    totals_by_week: dict[date, int] = {w: n for w, n in total_rows.all()}

    per_job = select(week, Job.id.label("job_id"), _unnest_skills()).where(*filters).subquery()
    skill_rows = await session.execute(
        select(per_job.c.week, per_job.c.skill, func.count(distinct(per_job.c.job_id)))
        .where(per_job.c.skill.in_(names))
        .group_by(per_job.c.week, per_job.c.skill)
    )
    counts: dict[tuple[date, str], int] = {(w, s): n for w, s, n in skill_rows.all()}

    week_starts = [since + timedelta(weeks=i) for i in range(weeks)]
    totals = [totals_by_week.get(w, 0) for w in week_starts]
    series = []
    for name in names:
        week_counts = [counts.get((w, name), 0) for w in week_starts]
        shares = [round(n / t, 4) if t else None for n, t in zip(week_counts, totals, strict=True)]
        series.append(SkillTrendSeries(skill=name, counts=week_counts, shares=shares))
    return SkillTrend(weeks=week_starts, totals=totals, series=series)


async def get_work_mode(
    session: AsyncSession, *, weeks: int, role: str | None = None, today: date | None = None
) -> CategoryStats:
    end = today or vn_today()
    return await _category(
        session, Job.work_mode, WORK_MODES, _job_filters(window_start(weeks, end), end, role)
    )


async def get_company_type(
    session: AsyncSession, *, weeks: int, role: str | None = None, today: date | None = None
) -> CategoryStats:
    end = today or vn_today()
    filters = _job_filters(window_start(weeks, end), end, role)
    return await _category(session, Job.company_type, COMPANY_TYPES, filters)


async def get_learn_next(
    session: AsyncSession, *, weeks: int, role: str | None = None, today: date | None = None
) -> LearnNext:
    """The most-required skills the user does not have yet (ui-spec 4.6 "Nên học tiếp").

    Ranked by how many JDs need the skill overall; `high_score_share` then tells how many of the
    JDs actually worth applying to (score ≥ HIGH_SCORE) need it — a skill common in poor-fit JDs
    is less urgent than its raw count suggests.
    """
    end = today or vn_today()
    filters = _job_filters(window_start(weeks, end), end, role)
    total = await _count_jobs(session, filters)
    owned = await _owned_skills(session)
    missing = await _skill_counts(session, filters, limit=LEARN_NEXT_COUNT, exclude=owned)

    high_filters = [*filters, Job.final_score >= HIGH_SCORE]
    high_total = await _count_jobs(session, high_filters)
    high_counts = dict(await _skill_counts(session, high_filters)) if high_total else {}
    items = [
        LearnNextItem(
            skill=s,
            count=n,
            share=_share(n, total),
            high_score_share=_share(high_counts.get(s, 0), high_total) if high_total else None,
        )
        for s, n in missing
    ]
    return LearnNext(high_score_jobs=high_total, items=items)


async def get_ai_cost(session: AsyncSession, *, days: int, today: date | None = None) -> AiCost:
    """AI spend per Vietnam day for the last `days` days (today included), and per task."""
    end = today or vn_today()
    start = end - timedelta(days=days - 1)
    day = cast(_vn_local(AiCall.created_at), Date).label("day")
    filters = [day >= start, day <= end]
    cost_sum = func.coalesce(func.sum(AiCall.cost_usd), 0)

    day_rows = await session.execute(
        select(day, func.count(), func.count().filter(AiCall.success.is_(False)), cost_sum)
        .where(*filters)
        .group_by(day)
    )
    per_day: dict[date, tuple[int, int, Decimal]] = {
        d: (n, failed, cost) for d, n, failed, cost in day_rows.all()
    }

    task_rows = await session.execute(
        select(AiCall.task, func.count(), cost_sum)
        .where(*filters)
        .group_by(AiCall.task)
        .order_by(desc(cost_sum), AiCall.task)
    )
    by_task = [AiCostTask(task=t, calls=n, cost_usd=float(cost)) for t, n, cost in task_rows.all()]

    by_day = []
    for i in range(days):
        d = start + timedelta(days=i)
        n, failed, cost = per_day.get(d, (0, 0, Decimal(0)))
        by_day.append(AiCostDay(date=d, calls=n, failed=failed, cost_usd=float(cost)))
    # Summed as Decimal, converted once: adding floats would print 0.035 as 0.035000000000000003.
    total_usd = float(sum((c for _, _, c in per_day.values()), Decimal(0)))
    total_calls = sum(n for n, _, _ in per_day.values())
    return AiCost(days=days, total_calls=total_calls, total_usd=total_usd, by_day=by_day, by_task=by_task)


# ---- helpers ---------------------------------------------------------------------------------


def _vn_local(column: Any) -> Any:
    """timestamptz → Vietnam wall-clock timestamp, so date/week truncation uses Vietnam days."""
    return func.timezone(VN_TZ_NAME, column)


def _job_filters(since: date, today: date, role: str | None) -> list[ColumnElement[bool]]:
    local_day = cast(_vn_local(Job.created_at), Date)
    filters = [Job.ingest_status == "done", local_day >= since, local_day <= today]
    if role:
        # Role = a word in the title ("backend", "AI engineer"). autoescape: a "%" typed by the
        # user is a literal character, not a wildcard matching every JD.
        filters.append(Job.title.icontains(role, autoescape=True))
    return filters


def _unnest_skills() -> Any:
    return func.unnest(Job.skills_required).label("skill")


async def _count_jobs(session: AsyncSession, filters: list[ColumnElement[bool]]) -> int:
    return await session.scalar(select(func.count()).select_from(Job).where(*filters)) or 0


async def _skill_counts(
    session: AsyncSession,
    filters: list[ColumnElement[bool]],
    *,
    limit: int | None = None,
    exclude: set[str] | None = None,
) -> list[tuple[str, int]]:
    """(skill, number of JDs requiring it), most common first, ties alphabetical (stable output).

    count(DISTINCT job_id) rather than count(*): a JD listing the same skill twice must still
    count once, or a share could exceed 100 %.
    """
    per_job = select(Job.id.label("job_id"), _unnest_skills()).where(*filters).subquery()
    n = func.count(distinct(per_job.c.job_id)).label("n")
    stmt = select(per_job.c.skill, n).group_by(per_job.c.skill).order_by(desc(n), per_job.c.skill)
    if exclude:
        stmt = stmt.where(per_job.c.skill.not_in(exclude))
    if limit is not None:
        stmt = stmt.limit(limit)
    return [(skill, count) for skill, count in (await session.execute(stmt)).all()]


async def _category(
    session: AsyncSession, column: Any, values: tuple[str, ...], filters: list[ColumnElement[bool]]
) -> CategoryStats:
    value = func.coalesce(column, "unknown")
    rows = await session.execute(select(value, func.count()).where(*filters).group_by(value))
    counts = dict.fromkeys(values, 0)
    for raw, n in rows.all():
        # A value outside the known list (old data, a future enum value) is shown as unknown
        # rather than dropped, so the parts always add up to total_jobs.
        key = raw if raw in counts else "unknown"
        counts[key] += n
    total = sum(counts.values())
    items = [CategoryCount(value=v, count=n, share=_share(n, total)) for v, n in counts.items()]
    return CategoryStats(total_jobs=total, items=items)


async def _owned_skills(session: AsyncSession) -> set[str]:
    profile = await profile_service.get_profile(session)
    return {skill.name for skill in profile.skills}


def _share(n: int, total: int) -> float:
    return round(n / total, 4) if total else 0.0
