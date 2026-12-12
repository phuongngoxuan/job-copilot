"""Personal KPIs of design.md section 16 ("App thực sự giúp tôi") — the data behind /me (T-028a).

Rules that shape this module:
- Every KPI of section 16 is always returned. When the app cannot give an honest number it says
  why (`reason`) instead of showing 0: "no eval run yet" and "eval scored 0 %" are different facts.
- A value needs MIN_SAMPLE data points; a median of 2 decisions would swing wildly from day to
  day. The weekly sparkline still shows whatever exists, so the user sees data arriving.
- Time-based KPIs use the same window and Vietnam calendar weeks as the market stats
  (stats_service.window_start); the value is over the whole window, `weekly` splits it per week.
"""

import logging
import statistics
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.extract import TASK as EXTRACT_TASK
from app.db.models import AiCall, Application, ApplicationEvent, Job, JobStatusEvent
from app.schemas.kpi import KpiItem, KpiKey, KpiReason, Kpis, KpiUnit
from app.services import application_service, salary_stats_service
from app.services.stats_service import VN_TZ, vn_today, window_start

logger = logging.getLogger(__name__)

MIN_SAMPLE = 5
# Targets from design.md 16 (ratios 0–1, like every share in /api/stats).
TARGET_AGREEMENT = 0.8  # U2
TARGET_MISSED = 0.10  # U3
MISSED_SCORE = 50  # U3: an applied job the app scored below this = the app judged it wrong
TARGET_EXTRACTION = 0.9  # U4
TARGET_ACTIVE_DAYS = 5  # U5, per 7 days
TARGET_CONTACT_RATE = 0.2  # U6
TARGET_MOCK_GAIN = 1  # U7, rubric points
TARGET_MARKET_N = 30  # U8
TARGET_SKILLS_CLOSED = 1  # U9, per month
TARGET_AI_COST_USD = 10  # U10, per month
TARGET_LATENCY_S = 8  # U11
TARGET_BREAKAGES = 0  # U12, per month

# Sources the user adds by hand: a JD arriving by email (T-045) happens without the user opening
# the app, so it must not count as a day of use for U5.
_MANUAL_SOURCES = ("manual", "url")
_SENT_STATUSES = ("applied", "screening", "interview", "offer")

Point = tuple[datetime, float]


async def get_kpis(session: AsyncSession, *, weeks: int, today: date | None = None) -> Kpis:
    end = today or vn_today()
    since = window_start(weeks, end)
    week_starts = [since + timedelta(weeks=i) for i in range(weeks)]
    # Half-open [start, stop) in Vietnam time; the upper bound keeps rows dated after a pinned
    # `today` (tests, or a clock skew) out of the numbers.
    start = datetime.combine(since, time(), VN_TZ)
    stop = datetime.combine(end + timedelta(days=1), time(), VN_TZ)
    window = _Window(week_starts, start, stop)

    items = [
        await _triage_time(session, window),
        await _suggestion_agreement(session, window),
        await _missed_good_jobs(session),
        _not_tracked("U4", "ratio", TARGET_EXTRACTION),  # eval runner: T-034
        await _active_days(session, window, end),
        await _contact_rate(session),
        _not_tracked("U7", "points", TARGET_MOCK_GAIN),  # mock interview: T-04x
        await _market_rate_sample(session),
        # Needs a history of profile skills (only the current list is stored).
        _not_tracked("U9", "count", TARGET_SKILLS_CLOSED),
        await _ai_cost(session, window, end),
        await _extract_latency(session, window),
        _not_tracked("U12", "count", TARGET_BREAKAGES, lower_is_better=True),  # no crash reports
    ]
    return Kpis(weeks=week_starts, items=items)


# ---- one function per KPI --------------------------------------------------------------------


@dataclass(frozen=True)
class _Window:
    week_starts: list[date]
    start: datetime  # inclusive, Monday 00:00 Vietnam time
    stop: datetime  # exclusive, the day after `today` 00:00

    def weekly(
        self, points: Sequence[Point], agg: Callable[[list[float]], float], empty: float | None = None
    ) -> list[float | None]:
        buckets: dict[date, list[float]] = {w: [] for w in self.week_starts}
        for ts, value in points:
            buckets.setdefault(_week_of(ts), []).append(value)
        return [agg(buckets[w]) if buckets[w] else empty for w in self.week_starts]


async def _triage_time(session: AsyncSession, window: _Window) -> KpiItem:
    """U1: seconds from a JD entering the app to the user's first save/ignore of it (median).

    The backlog's definition (arrival → decision), not "opened → decision": the app does not
    record when a JD is opened. No target: design compares against a baseline measured by hand.
    """
    first = _first_decisions()
    rows = await session.execute(
        select(first.c.created_at, Job.created_at)
        .join(Job, Job.id == first.c.job_id)
        .where(first.c.created_at >= window.start, first.c.created_at < window.stop)
    )
    points = [(decided, (decided - created).total_seconds()) for decided, created in rows.all()]
    values = [v for _, v in points]
    return _item(
        "U1",
        "seconds",
        None,
        lower_is_better=True,
        value=_median(values) if values else None,
        sample_size=len(values),
        weekly=window.weekly(points, _median),
    )


async def _suggestion_agreement(session: AsyncSession, window: _Window) -> KpiItem:
    """U2: share of triage decisions that match the should_apply suggestion shown at the time.

    Same "first decision per JD" as U1: an undo and re-decide must not count one JD twice.
    """
    first = _first_decisions()
    rows = await session.execute(
        select(first.c.created_at, first.c.to_status, first.c.suggested_apply).where(
            first.c.suggested_apply.is_not(None),
            first.c.created_at >= window.start,
            first.c.created_at < window.stop,
        )
    )
    points = [(at, 1.0 if (to == "saved") == suggested else 0.0) for at, to, suggested in rows.all()]
    values = [v for _, v in points]
    return _item(
        "U2",
        "ratio",
        TARGET_AGREEMENT,
        value=_mean(values) if values else None,
        sample_size=len(values),
        weekly=window.weekly(points, _mean),
    )


async def _missed_good_jobs(session: AsyncSession) -> KpiItem:
    """U3: of the scored jobs the user applied to, the share the app had scored below 50.

    "Applied" = the application ever reached applied or later (event history), so one rejected
    after applying still counts. All time, no window: applications are few.
    """
    reached_sent = select(ApplicationEvent.application_id).where(
        ApplicationEvent.to_status.in_(_SENT_STATUSES)
    )
    scores = (
        await session.scalars(
            select(Job.final_score)
            .join(Application, Application.job_id == Job.id)
            .where(Application.id.in_(reached_sent), Job.final_score.is_not(None))
        )
    ).all()
    missed = sum(1 for s in scores if s is not None and s < MISSED_SCORE)
    return _item(
        "U3",
        "ratio",
        TARGET_MISSED,
        lower_is_better=True,
        value=round(missed / len(scores), 4) if scores else None,
        sample_size=len(scores),
    )


async def _active_days(session: AsyncSession, window: _Window, end: date) -> KpiItem:
    """U5: days in the last 7 (today included) on which the user did something in the app.

    Proxy: the app has no "opened" ping, so a day counts when the user added a JD by hand,
    triaged one, or moved an application. A day of only reading is missed — undercounting is the
    honest direction for a "do I use it?" KPI.
    """
    timestamps: list[datetime] = []
    for column, extra in (
        (Job.created_at, [Job.source.in_(_MANUAL_SOURCES)]),
        (JobStatusEvent.created_at, []),
        (ApplicationEvent.created_at, []),
    ):
        rows = await session.scalars(
            select(column).where(column >= window.start, column < window.stop, *extra)
        )
        timestamps.extend(rows.all())

    days = {ts.astimezone(VN_TZ).date() for ts in timestamps}
    last_7 = sum(1 for d in days if end - timedelta(days=6) <= d <= end)
    # One point per distinct day, so the weekly sum is "active days that week".
    points = [(datetime.combine(d, time(12), VN_TZ), 1.0) for d in days]
    return _item(
        "U5",
        "days",
        TARGET_ACTIVE_DAYS,
        value=last_7,
        sample_size=last_7,
        min_sample=0,
        weekly=window.weekly(points, sum, empty=0),
    )


async def _contact_rate(session: AsyncSession) -> KpiItem:
    """U6: share of sent applications that got a reply (reached screening or later).

    `met` checks the rate only; design's second target (≥ 40 applications) is `sample_size`,
    which the UI shows next to it — a 20 % rate after 5 applications is a real (early) result.
    """
    funnel = await application_service.get_funnel(session)
    reached = {stage.status: stage.reached for stage in funnel.stages}
    applied, contacted = reached["applied"], reached["screening"]
    return _item(
        "U6",
        "ratio",
        TARGET_CONTACT_RATE,
        value=round(contacted / applied, 4) if applied else None,
        sample_size=applied,
    )


async def _market_rate_sample(session: AsyncSession) -> KpiItem:
    """U8: how many salaried JDs back "Giá của bạn" (all levels — the profile has no level)."""
    rate = await salary_stats_service.get_my_market_rate(session)
    return _item("U8", "count", TARGET_MARKET_N, value=rate.n, sample_size=rate.n, min_sample=0)


async def _ai_cost(session: AsyncSession, window: _Window, end: date) -> KpiItem:
    """U10: AI spend in the current Vietnam calendar month (target is per month)."""
    month_start = datetime.combine(end.replace(day=1), time(), VN_TZ)
    start = min(window.start, month_start)
    rows = await session.execute(
        select(AiCall.created_at, AiCall.cost_usd).where(
            AiCall.created_at >= start, AiCall.created_at < window.stop
        )
    )
    calls = rows.all()
    # Summed as Decimal, converted once (same reason as stats_service.get_ai_cost).
    month_total = sum((cost for at, cost in calls if at >= month_start), Decimal(0))
    points = [(at, float(cost)) for at, cost in calls if at >= window.start]
    return _item(
        "U10",
        "usd",
        TARGET_AI_COST_USD,
        lower_is_better=True,
        value=round(float(month_total), 4),
        sample_size=len(calls),
        min_sample=0,
        weekly=window.weekly(points, lambda v: round(sum(v), 4), empty=0),
    )


async def _extract_latency(session: AsyncSession, window: _Window) -> KpiItem:
    """U11: median seconds of a successful JD extraction.

    Stand-in for "add JD → has a score" until scoring exists (T-022): extraction is today the
    whole wait. Failed calls are excluded — their latency is a timeout, not the user's wait for
    a score they never got.
    """
    rows = await session.execute(
        select(AiCall.created_at, AiCall.latency_ms).where(
            AiCall.task == EXTRACT_TASK,
            AiCall.success.is_(True),
            AiCall.latency_ms.is_not(None),
            AiCall.created_at >= window.start,
            AiCall.created_at < window.stop,
        )
    )
    # `ms is not None` is already guaranteed by the WHERE; repeated for the type checker.
    points = [(at, ms / 1000) for at, ms in rows.all() if ms is not None]
    values = [v for _, v in points]
    return _item(
        "U11",
        "seconds",
        TARGET_LATENCY_S,
        lower_is_better=True,
        value=_median(values) if values else None,
        sample_size=len(values),
        weekly=window.weekly(points, _median),
    )


# ---- helpers ---------------------------------------------------------------------------------


def _item(
    key: KpiKey,
    unit: KpiUnit,
    target: float | None,
    *,
    value: float | None,
    sample_size: int,
    lower_is_better: bool = False,
    min_sample: int = MIN_SAMPLE,
    weekly: list[float | None] | None = None,
) -> KpiItem:
    enough = value is not None and sample_size >= min_sample
    shown = value if enough else None
    met = (
        None if shown is None or target is None else (shown <= target if lower_is_better else shown >= target)
    )
    reason: KpiReason | None = None if enough else "insufficient_data"
    return KpiItem(
        key=key,
        value=shown,
        unit=unit,
        target=target,
        lower_is_better=lower_is_better,
        met=met,
        sample_size=sample_size,
        reason=reason,
        weekly=weekly or [],
    )


def _not_tracked(key: KpiKey, unit: KpiUnit, target: float, *, lower_is_better: bool = False) -> KpiItem:
    return KpiItem(
        key=key,
        value=None,
        unit=unit,
        target=target,
        lower_is_better=lower_is_better,
        met=None,
        sample_size=0,
        reason="not_tracked",
        weekly=[],
    )


def _first_decisions() -> Any:
    """Each JD's first triage event out of "new" (row number 1 per job, earliest first)."""
    rank = (
        func.row_number()
        .over(partition_by=JobStatusEvent.job_id, order_by=(JobStatusEvent.created_at, JobStatusEvent.id))
        .label("rank")
    )
    ranked = (
        select(
            JobStatusEvent.job_id,
            JobStatusEvent.created_at,
            JobStatusEvent.to_status,
            JobStatusEvent.suggested_apply,
            rank,
        )
        .where(JobStatusEvent.from_status == "new")
        .subquery()
    )
    return select(ranked).where(ranked.c.rank == 1).subquery()


def _week_of(ts: datetime) -> date:
    day = ts.astimezone(VN_TZ).date()
    return day - timedelta(days=day.weekday())


def _median(values: list[float]) -> float:
    return round(statistics.median(values), 1)


def _mean(values: list[float]) -> float:
    return round(statistics.fmean(values), 4)
