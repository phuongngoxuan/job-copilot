"""HTTP layer for /api/jobs (T-013): validation + status codes only; logic is in job_service.

Status codes the UI relies on:
- 201 JD saved and analyzed; 202 JD saved but AI failed (body has `message`, retry via /reanalyze)
- 409 duplicate (body has `existing_id` so the UI can link to it); 413 text > 30k characters
- 422 invalid body/query, or a URL that could not be fetched (message says "paste the JD")
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import get_ai_client
from app.db.session import get_db
from app.ingest.url_fetch import FetchError
from app.schemas.job import JobCreate, JobDetail, JobFilters, JobIngestResult, JobPage, JobUpdate
from app.services import job_service
from app.services.job_service import (
    AIClientProvider,
    DuplicateJobError,
    JobNotFoundError,
    JobTooLargeError,
)

router = APIRouter(prefix="/api/jobs", tags=["jobs"])

Session = Annotated[AsyncSession, Depends(get_db)]


def get_ai_client_provider() -> AIClientProvider:
    # Returns the factory, not a client: building the real client fails without an API key,
    # and that must happen inside the service's try (→ JD saved as "failed"), not here (→ 500).
    # Tests override this dependency to hand in a client backed by fake_llm.
    return get_ai_client


AIProvider = Annotated[AIClientProvider, Depends(get_ai_client_provider)]


def _status_for(result: JobIngestResult, ok: int) -> int:
    return status.HTTP_202_ACCEPTED if result.message is not None else ok


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses={202: {"model": JobIngestResult}, 409: {}, 413: {}, 422: {}},
)
async def create_job(
    data: JobCreate, response: Response, session: Session, ai: AIProvider
) -> JobIngestResult:
    result = await job_service.ingest_job(session, data, ai)
    response.status_code = _status_for(result, status.HTTP_201_CREATED)
    return result


@router.get("")
async def list_jobs(filters: Annotated[JobFilters, Query()], session: Session) -> JobPage:
    return await job_service.list_jobs(session, filters)


@router.get("/{job_id}", responses={404: {}})
async def get_job(job_id: int, session: Session) -> JobDetail:
    return await job_service.get_job(session, job_id)


@router.patch("/{job_id}", responses={404: {}})
async def update_job(job_id: int, data: JobUpdate, session: Session) -> JobDetail:
    return await job_service.update_job_status(session, job_id, data)


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
async def delete_job(job_id: int, session: Session) -> None:
    await job_service.delete_job(session, job_id)


@router.post("/{job_id}/reanalyze", responses={202: {"model": JobIngestResult}, 404: {}})
async def reanalyze_job(job_id: int, response: Response, session: Session, ai: AIProvider) -> JobIngestResult:
    result = await job_service.reanalyze_job(session, job_id, ai)
    response.status_code = _status_for(result, status.HTTP_200_OK)
    return result


# ---- service exceptions → HTTP (registered on the app in main.py) ----------------------------
# Handlers instead of try/except in every endpoint: one mapping, and endpoints stay one line.


async def _duplicate(_: Request, exc: Exception) -> JSONResponse:
    # FastAPI only routes DuplicateJobError here; the check just narrows the type for mypy.
    existing_id = exc.existing_id if isinstance(exc, DuplicateJobError) else None
    return JSONResponse(status_code=409, content={"detail": str(exc), "existing_id": existing_id})


async def _too_large(_: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=413, content={"detail": str(exc)})


async def _not_found(_: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


async def _fetch_failed(_: Request, exc: Exception) -> JSONResponse:
    # FetchError messages are written for the user (Vietnamese, "Hãy dán nội dung JD").
    return JSONResponse(status_code=422, content={"detail": str(exc)})


EXCEPTION_HANDLERS = {
    DuplicateJobError: _duplicate,
    JobTooLargeError: _too_large,
    JobNotFoundError: _not_found,
    FetchError: _fetch_failed,
}
