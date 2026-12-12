"""HTTP layer for /api/stats (T-026a, salary T-027a, KPIs T-028a, today T-028b): param validation only.

The SQL lives in stats_service, salary_stats_service, kpi_service and today_service.

Every endpoint is a read over the user's own data, so the only error is 422 for bad params.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.schemas import Level
from app.db.session import get_db
from app.schemas.kpi import MIN_KPI_WEEKS, Kpis
from app.schemas.stats import (
    MAX_COST_DAYS,
    MAX_TREND_SKILLS,
    MAX_WEEKS,
    AiCost,
    CategoryStats,
    LearnNext,
    MyMarketRate,
    SalaryStats,
    SkillsStats,
    SkillTrend,
)
from app.schemas.today import TodaySummary
from app.services import kpi_service, salary_stats_service, stats_service, today_service

router = APIRouter(prefix="/api/stats", tags=["stats"])

Session = Annotated[AsyncSession, Depends(get_db)]
Weeks = Annotated[int, Query(ge=1, le=MAX_WEEKS, description="Last N calendar weeks, this week included")]
Role = Annotated[str | None, Query(max_length=100, description="Word that must appear in the JD title")]
# Literal from the extraction schema → FastAPI answers 422 for a level that cannot exist.
JobLevel = Annotated[Level | None, Query(description="Only JDs at this level")]


@router.get("/skills", responses={422: {}})
async def get_skills(session: Session, weeks: Weeks = 8, role: Role = None) -> SkillsStats:
    return await stats_service.get_skills(session, weeks=weeks, role=role)


@router.get("/skills/trend", responses={422: {}})
async def get_skill_trend(
    session: Session,
    skills: Annotated[list[str], Query(min_length=1, max_length=MAX_TREND_SKILLS)],
    weeks: Weeks = 8,
    role: Role = None,
) -> SkillTrend:
    return await stats_service.get_skill_trend(session, skills=skills, weeks=weeks, role=role)


@router.get("/work-mode", responses={422: {}})
async def get_work_mode(session: Session, weeks: Weeks = 8, role: Role = None) -> CategoryStats:
    return await stats_service.get_work_mode(session, weeks=weeks, role=role)


@router.get("/company-type", responses={422: {}})
async def get_company_type(session: Session, weeks: Weeks = 8, role: Role = None) -> CategoryStats:
    return await stats_service.get_company_type(session, weeks=weeks, role=role)


@router.get("/learn-next", responses={422: {}})
async def get_learn_next(session: Session, weeks: Weeks = 8, role: Role = None) -> LearnNext:
    return await stats_service.get_learn_next(session, weeks=weeks, role=role)


@router.get("/salary", responses={422: {}})
async def get_salary(
    session: Session,
    level: JobLevel = None,
    skill: Annotated[str | None, Query(max_length=100, description="Only JDs requiring this skill")] = None,
) -> SalaryStats:
    return await salary_stats_service.get_salary(session, level=level, skill=skill)


@router.get("/my-market-rate", responses={422: {}})
async def get_my_market_rate(session: Session, level: JobLevel = None) -> MyMarketRate:
    return await salary_stats_service.get_my_market_rate(session, level=level)


@router.get("/kpi", responses={422: {}})
async def get_kpis(
    session: Session,
    weeks: Annotated[int, Query(ge=MIN_KPI_WEEKS, le=MAX_WEEKS, description="Sparkline length in weeks")] = 8,
) -> Kpis:
    return await kpi_service.get_kpis(session, weeks=weeks)


@router.get("/today")
async def get_today(session: Session) -> TodaySummary:
    return await today_service.get_today(session)


@router.get("/ai-cost", responses={422: {}})
async def get_ai_cost(session: Session, days: Annotated[int, Query(ge=1, le=MAX_COST_DAYS)] = 30) -> AiCost:
    return await stats_service.get_ai_cost(session, days=days)
