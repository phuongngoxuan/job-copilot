"""HTTP layer for /api/profile (T-020a): validation only; logic is in profile_service."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.schemas.profile import ProfileIn, ProfileOut
from app.services import profile_service

router = APIRouter(prefix="/api/profile", tags=["profile"])

Session = Annotated[AsyncSession, Depends(get_db)]


@router.get("")
async def get_profile(session: Session) -> ProfileOut:
    return await profile_service.get_profile(session)


@router.put("", responses={422: {}})
async def put_profile(data: ProfileIn, session: Session) -> ProfileOut:
    return await profile_service.save_profile(session, data)


@router.get("/skill-options")
async def get_skill_options() -> list[str]:
    return profile_service.skill_options()
