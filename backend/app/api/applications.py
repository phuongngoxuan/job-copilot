"""HTTP layer for /api/applications (T-024): validation + status codes; logic is in application_service.

- 201 created; 404 application (or, on create, the JD) not found
- 409 the JD is already tracked (body has `existing_id` so the UI can open that card)
- 422 invalid body/query
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.schemas.application import (
    ApplicationCreate,
    ApplicationDetail,
    ApplicationOut,
    ApplicationStatus,
    ApplicationUpdate,
    Funnel,
)
from app.services import application_service
from app.services.application_service import ApplicationExistsError, ApplicationNotFoundError

router = APIRouter(prefix="/api/applications", tags=["applications"])

Session = Annotated[AsyncSession, Depends(get_db)]


@router.post("", status_code=status.HTTP_201_CREATED, responses={404: {}, 409: {}, 422: {}})
async def create_application(data: ApplicationCreate, session: Session) -> ApplicationOut:
    return await application_service.create_application(session, data)


@router.get("", responses={422: {}})
async def list_applications(
    session: Session, status: ApplicationStatus | None = None
) -> list[ApplicationOut]:
    return await application_service.list_applications(session, status)


# Declared before "/{application_id}" so "funnel" is never parsed as an id.
@router.get("/funnel")
async def get_funnel(session: Session) -> Funnel:
    return await application_service.get_funnel(session)


@router.get("/{application_id}", responses={404: {}})
async def get_application(application_id: int, session: Session) -> ApplicationDetail:
    return await application_service.get_application(session, application_id)


@router.patch("/{application_id}", responses={404: {}, 422: {}})
async def update_application(
    application_id: int, data: ApplicationUpdate, session: Session
) -> ApplicationDetail:
    return await application_service.update_application(session, application_id, data)


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
async def delete_application(application_id: int, session: Session) -> None:
    await application_service.delete_application(session, application_id)


# ---- service exceptions → HTTP (registered on the app in main.py) ----------------------------


async def _exists(_: Request, exc: Exception) -> JSONResponse:
    # FastAPI only routes ApplicationExistsError here; the check just narrows the type for mypy.
    existing_id = exc.existing_id if isinstance(exc, ApplicationExistsError) else None
    return JSONResponse(status_code=409, content={"detail": str(exc), "existing_id": existing_id})


async def _not_found(_: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


# JobNotFoundError (create for a missing JD) is already mapped to 404 by api/jobs.py.
EXCEPTION_HANDLERS = {
    ApplicationExistsError: _exists,
    ApplicationNotFoundError: _not_found,
}
