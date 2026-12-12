"""Request/response models for /api/applications (T-024)."""

from datetime import date, datetime
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

ApplicationStatus = Literal["saved", "applied", "screening", "interview", "offer", "rejected", "ghosted"]
# The funnel's stages, in order. rejected/ghosted are exits from the pipeline, not stages.
FUNNEL_STAGES: tuple[ApplicationStatus, ...] = ("saved", "applied", "screening", "interview", "offer")

MAX_NEXT_STEP_CHARS = 500
MAX_NOTES_CHARS = 10_000


class ApplicationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_id: int = Field(gt=0)
    # Not always "saved": the user may start tracking a job they applied to before using the app.
    status: ApplicationStatus = "saved"
    applied_at: date | None = None
    next_step: str | None = Field(default=None, max_length=MAX_NEXT_STEP_CHARS)
    next_date: date | None = None
    notes: str | None = Field(default=None, max_length=MAX_NOTES_CHARS)


class ApplicationUpdate(BaseModel):
    """PATCH body: only the fields actually sent are changed (`model_fields_set`).

    That is what lets `{"next_step": null}` clear a field while an omitted field is left alone.
    job_id is not editable — moving an application to another JD would rewrite its history.
    """

    model_config = ConfigDict(extra="forbid")

    status: ApplicationStatus | None = None
    applied_at: date | None = None
    next_step: str | None = Field(default=None, max_length=MAX_NEXT_STEP_CHARS)
    next_date: date | None = None
    notes: str | None = Field(default=None, max_length=MAX_NOTES_CHARS)

    @model_validator(mode="after")
    def _status_not_null(self) -> Self:
        # Every other field may be cleared; an application without a status cannot exist.
        if "status" in self.model_fields_set and self.status is None:
            raise ValueError("status cannot be null")
        return self


class ApplicationJob(BaseModel):
    """The few JD fields a Kanban card shows — not the whole JD."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str | None
    company: str | None
    final_score: int | None


class ApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: int
    job: ApplicationJob
    status: ApplicationStatus
    applied_at: date | None
    next_step: str | None
    next_date: date | None
    notes: str | None
    # When the status last changed — the UI's "days in this column" (red after 14 days).
    status_changed_at: datetime
    created_at: datetime
    updated_at: datetime


class ApplicationEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_status: ApplicationStatus | None
    to_status: ApplicationStatus
    created_at: datetime


class ApplicationDetail(ApplicationOut):
    events: list[ApplicationEventOut]


class FunnelStage(BaseModel):
    status: ApplicationStatus
    # Applications that got at least this far (counting ones that moved on or were rejected later).
    reached: int
    # reached / reached of the previous stage; None for the first stage or when the previous is 0.
    conversion_rate: float | None


class Funnel(BaseModel):
    stages: list[FunnelStage]
    # How many applications are in each status right now (the Kanban column counts).
    current: dict[ApplicationStatus, int]
    total: int
