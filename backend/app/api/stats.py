"""HTTP layer for /api/stats (T-026a): query-param validation only; the SQL is in stats_service.

Every endpoint is a read over the user's own data, so the only error is 422 for bad params.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.schemas.stats import (
    MAX_COST_DAYS,
    MAX_TREND_SKILLS,
    MAX_WEEKS,
    AiCost,
    CategoryStats,
    LearnNext,
    SkillsStats,
    SkillTrend,
)
from app.services import stats_service

router = APIRouter(prefix="/api/stats", tags=["stats"])

Session = Annotated[AsyncSession, Depends(get_db)]
Weeks = Annotated[int, Query(ge=1, le=MAX_WEEKS, description="Last N calendar weeks, this week included")]
Role = Annotated[str | None, Query(max_length=100, description="Word that must appear in the JD title")]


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


@router.get("/ai-cost", responses={422: {}})
async def get_ai_cost(session: Session, days: Annotated[int, Query(ge=1, le=MAX_COST_DAYS)] = 30) -> AiCost:
    return await stats_service.get_ai_cost(session, days=days)
