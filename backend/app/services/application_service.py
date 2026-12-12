"""Application tracker (T-024): CRUD, status history, funnel.

The rule that shapes this module: every status change goes through `_set_status`, which writes
exactly one `application_events` row. The funnel and the KPIs (T-028) are computed from that
history, so a status change that skipped it would silently corrupt every statistic.

Raises domain exceptions (no HTTP here); `api/applications.py` maps them to status codes.
"""

import logging
from datetime import date
from typing import get_args

from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Application, ApplicationEvent, Job
from app.schemas.application import (
    FUNNEL_STAGES,
    ApplicationCreate,
    ApplicationDetail,
    ApplicationOut,
    ApplicationStatus,
    ApplicationUpdate,
    Funnel,
    FunnelStage,
)
from app.services.job_service import JobNotFoundError

logger = logging.getLogger(__name__)

# Statuses that mean "the CV has been sent". Entering one of them with no applied_at fills it
# in, so the user does not have to type a date when dragging a card to "Applied".
_SENT_STATUSES = frozenset({"applied", "screening", "interview", "offer"})


class ApplicationServiceError(Exception):
    """Base for errors the API turns into a 4xx response; the message is user-facing."""


class ApplicationNotFoundError(ApplicationServiceError):
    def __init__(self, application_id: int) -> None:
        super().__init__(f"Không tìm thấy hồ sơ ứng tuyển #{application_id}.")
        self.application_id = application_id


class ApplicationExistsError(ApplicationServiceError):
    def __init__(self, existing_id: int) -> None:
        super().__init__("JD này đã có trong tracker.")
        self.existing_id = existing_id


async def create_application(session: AsyncSession, data: ApplicationCreate) -> ApplicationOut:
    """Start tracking a JD. Raises JobNotFoundError, or ApplicationExistsError (with its id)."""
    if await session.get(Job, data.job_id) is None:
        raise JobNotFoundError(data.job_id)
    existing_id = await _find_id_by_job(session, data.job_id)
    if existing_id is not None:
        raise ApplicationExistsError(existing_id)

    application = Application(
        job_id=data.job_id,
        applied_at=data.applied_at,
        next_step=data.next_step,
        next_date=data.next_date,
        notes=data.notes,
    )
    _set_status(application, data.status)
    try:
        # SAVEPOINT: if a concurrent request created the same application first, only this
        # INSERT is undone and the session can still look up the winner's id.
        async with session.begin_nested():
            session.add(application)
    except IntegrityError:
        existing_id = await _find_id_by_job(session, data.job_id)
        if existing_id is None:
            raise
        raise ApplicationExistsError(existing_id) from None
    await session.commit()
    logger.info("application %s created for job %s (%s)", application.id, data.job_id, data.status)
    return ApplicationOut.model_validate(await _load(session, application.id))


async def list_applications(session: AsyncSession, status: ApplicationStatus | None) -> list[ApplicationOut]:
    """All applications (one user → at most a few hundred, so no paging), most recently moved first."""
    stmt = select(Application).options(selectinload(Application.job))
    if status is not None:
        stmt = stmt.where(Application.status == status)
    stmt = stmt.order_by(Application.status_changed_at.desc(), Application.id.desc())
    return [ApplicationOut.model_validate(a) for a in (await session.scalars(stmt)).all()]


async def get_application(session: AsyncSession, application_id: int) -> ApplicationDetail:
    return ApplicationDetail.model_validate(await _load(session, application_id))


async def update_application(
    session: AsyncSession, application_id: int, data: ApplicationUpdate
) -> ApplicationDetail:
    """Change only the fields that were sent. A real status change records one event."""
    # Row lock until commit: two quick drags of the same card would otherwise both read the
    # old status and record two events with the same from_status, corrupting the history.
    application = await _load(session, application_id, for_update=True)
    # status is never None here when sent — ApplicationUpdate rejects an explicit null.
    if data.status is not None and data.status != application.status:
        _set_status(application, data.status)
    # After the status change on purpose: an applied_at sent in the same request (even null)
    # wins over the automatic "today" that _set_status fills in.
    sent = data.model_fields_set
    for field in ("applied_at", "next_step", "next_date", "notes"):
        if field in sent:
            setattr(application, field, getattr(data, field))
    await session.commit()
    return ApplicationDetail.model_validate(await _load(session, application_id))


async def delete_application(session: AsyncSession, application_id: int) -> None:
    application = await _load(session, application_id)
    await session.delete(application)
    await session.commit()


async def get_funnel(session: AsyncSession) -> Funnel:
    """How far applications got through saved → applied → screening → interview → offer.

    "Reached" = the furthest stage an application ever entered (from its event history), not its
    current status: a candidate rejected after the interview still counts as having reached the
    interview, otherwise every rejection would make the earlier conversion rates look worse.
    A stage counts every application that reached it *or any later stage*, so one created
    directly as "interview" also counts as saved and applied.
    """
    stage_rank = case(
        {stage: rank for rank, stage in enumerate(FUNNEL_STAGES)}, value=ApplicationEvent.to_status
    )
    # Outer join + coalesce(…, 0): an application whose only events are exits (rejected/ghosted)
    # still counts as "saved" — every tracked application was at least saved.
    furthest = (
        select(func.coalesce(func.max(stage_rank), 0))
        .select_from(Application)
        .outerjoin(ApplicationEvent, ApplicationEvent.application_id == Application.id)
        .group_by(Application.id)
    )
    ranks = list((await session.scalars(furthest)).all())

    stages: list[FunnelStage] = []
    previous: int | None = None
    for rank, stage in enumerate(FUNNEL_STAGES):
        reached = sum(1 for r in ranks if r >= rank)
        rate = round(reached / previous, 4) if previous else None
        stages.append(FunnelStage(status=stage, reached=reached, conversion_rate=rate))
        previous = reached

    rows = await session.execute(select(Application.status, func.count()).group_by(Application.status))
    counts = {status: count for status, count in rows.all()}
    # Every status listed, zeros included, so the UI never has to guess a missing key.
    current: dict[ApplicationStatus, int] = {s: counts.get(s, 0) for s in get_args(ApplicationStatus)}
    return Funnel(stages=stages, current=current, total=len(ranks))


# ---- helpers ---------------------------------------------------------------------------------


def _set_status(application: Application, status: ApplicationStatus) -> None:
    """The only place a status is assigned — always paired with its history event.

    `application` must be new or loaded via `_load` (events eager-loaded): appending to the
    relationship is what makes SQLAlchemy insert the event with the right application_id, even
    for a brand-new application whose id does not exist until the flush.
    """
    is_new = application.id is None
    previous = None if is_new else application.status
    application.status = status
    application.status_changed_at = func.now()
    if status in _SENT_STATUSES and application.applied_at is None:
        # Server-local date: the app runs on the user's own machine in Vietnam.
        application.applied_at = date.today()
    application.events.append(ApplicationEvent(from_status=previous, to_status=status))


async def _find_id_by_job(session: AsyncSession, job_id: int) -> int | None:
    return await session.scalar(select(Application.id).where(Application.job_id == job_id))


async def _load(session: AsyncSession, application_id: int, *, for_update: bool = False) -> Application:
    """The application with its JD and history eager-loaded (relationships are lazy="raise").

    populate_existing: values the DB computed on the last write (now() timestamps) replace
    whatever stale copy this session's identity map still holds.
    """
    stmt = (
        select(Application)
        .where(Application.id == application_id)
        .options(selectinload(Application.job), selectinload(Application.events))
        .execution_options(populate_existing=True)
    )
    if for_update:
        stmt = stmt.with_for_update()
    application = await session.scalar(stmt)
    if application is None:
        raise ApplicationNotFoundError(application_id)
    return application
