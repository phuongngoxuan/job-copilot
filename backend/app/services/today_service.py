"""The 4 KPI cards of the "Hôm nay" page (ui-spec 4.1, T-028b).

Only the counts live here. The page's lists (top 5 JDs, to-dos, missing skills) come from
existing endpoints — /api/jobs, /api/applications, /api/stats/learn-next — so there is one
place that decides what "a job" or "an application" looks like.

"Today" and "this week" are Vietnam dates (same as stats_service): at 06:00 in Hanoi it is
still yesterday in UTC, and a UTC "since yesterday" would hide last night's JDs.
"""

import logging
from datetime import date, datetime, time, timedelta

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Application, Job
from app.schemas.today import TodaySummary
from app.services.stats_service import VN_TZ, vn_today

logger = logging.getLogger(__name__)

# ui-spec 4.1 score band "Rất hợp" (80–100).
VERY_GOOD_SCORE = 80
# Applications per week the user aims for. design.md 16 gives no weekly number; 10 is the
# figure in the ui-spec 4.1 mock-up and matches U6's 40 applications in about a month.
APPLY_TARGET_WEEK = 10


async def get_today(session: AsyncSession, *, today: date | None = None) -> TodaySummary:
    day = today or vn_today()
    since = datetime.combine(day - timedelta(days=1), time(), VN_TZ)
    # Exclusive upper bound: rows dated after a pinned `today` (tests, clock skew) stay out.
    stop = datetime.combine(day + timedelta(days=1), time(), VN_TZ)
    monday = day - timedelta(days=day.weekday())

    new_since_yesterday = await _count(
        session, select(Job.id).where(Job.created_at >= since, Job.created_at < stop)
    )
    very_good = await _count(
        session, select(Job.id).where(Job.status == "new", Job.final_score >= VERY_GOOD_SCORE)
    )
    upcoming_interviews = await _count(
        session,
        select(Application.id).where(Application.status == "interview", Application.next_date >= day),
    )
    # applied_at, not the current status: an application rejected two days after it was sent
    # was still sent this week.
    applied_this_week = await _count(
        session,
        select(Application.id).where(Application.applied_at >= monday, Application.applied_at <= day),
    )
    return TodaySummary(
        today=day,
        new_since_yesterday=new_since_yesterday,
        very_good=very_good,
        upcoming_interviews=upcoming_interviews,
        applied_this_week=applied_this_week,
        apply_target_week=APPLY_TARGET_WEEK,
    )


async def _count(session: AsyncSession, ids: Select[int]) -> int:
    count = await session.scalar(select(func.count()).select_from(ids.subquery()))
    return int(count or 0)
