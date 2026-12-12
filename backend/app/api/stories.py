"""HTTP layer for /api/stories (T-030a): validation + status codes; logic is in story_service.

- 201 created; 204 deleted; 404 story not found; 422 invalid body
- 503 on /review when the AI step failed (body `detail` is a user-facing message; nothing stored)
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.jobs import AIProvider
from app.db.session import get_db
from app.schemas.story import StoryIn, StoryOut, StoryReview
from app.services import story_service
from app.services.story_service import StoryNotFoundError, StoryReviewUnavailableError

router = APIRouter(prefix="/api/stories", tags=["stories"])

Session = Annotated[AsyncSession, Depends(get_db)]


@router.post("", status_code=status.HTTP_201_CREATED, responses={422: {}})
async def create_story(data: StoryIn, session: Session) -> StoryOut:
    return await story_service.create_story(session, data)


@router.get("")
async def list_stories(session: Session) -> list[StoryOut]:
    return await story_service.list_stories(session)


@router.get("/{story_id}", responses={404: {}})
async def get_story(story_id: int, session: Session) -> StoryOut:
    return await story_service.get_story(session, story_id)


@router.put("/{story_id}", responses={404: {}, 422: {}})
async def update_story(story_id: int, data: StoryIn, session: Session) -> StoryOut:
    return await story_service.update_story(session, story_id, data)


@router.delete("/{story_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
async def delete_story(story_id: int, session: Session) -> None:
    await story_service.delete_story(session, story_id)


@router.post("/{story_id}/review", responses={404: {}, 503: {}})
async def review_story(story_id: int, session: Session, ai: AIProvider) -> StoryReview:
    return await story_service.review_story(session, story_id, ai)


# ---- service exceptions → HTTP (registered on the app in main.py) ----------------------------


async def _not_found(_: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


async def _unavailable(_: Request, exc: Exception) -> JSONResponse:
    # 503, not 502/500: the story is fine and the request can simply be retried later.
    return JSONResponse(status_code=503, content={"detail": str(exc)})


EXCEPTION_HANDLERS = {
    StoryNotFoundError: _not_found,
    StoryReviewUnavailableError: _unavailable,
}
