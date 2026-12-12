"""Request/response models for /api/jobs (T-013).

The API layer only ever sees these models, never the ORM `Job`: the architecture lint forbids
`api/` from importing `app.db.models`, and a separate response model means a new DB column is
never exposed by accident.
"""

from datetime import date, datetime
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

JobStatus = Literal["new", "saved", "ignored"]
IngestStatus = Literal["pending", "done", "failed"]
JobSort = Literal["created_at", "-created_at", "final_score", "-final_score", "salary_max", "-salary_max"]


class JobCreate(BaseModel):
    """Exactly one of `text` (pasted JD) or `url` (page to fetch)."""

    model_config = ConfigDict(extra="forbid")

    text: str | None = None
    url: str | None = Field(default=None, max_length=2048)

    @model_validator(mode="after")
    def _exactly_one_source(self) -> Self:
        has_text = bool(self.text and self.text.strip())
        has_url = bool(self.url and self.url.strip())
        if has_text == has_url:
            raise ValueError("send exactly one of 'text' or 'url'")
        return self


class JobUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: JobStatus


class JobSummary(BaseModel):
    """One Inbox row: everything except the (large) raw JD text."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    source: str
    source_url: str | None
    title: str | None
    company: str | None
    location: str | None
    work_mode: str | None
    level: str | None
    salary_min: int | None
    salary_max: int | None
    salary_currency: str | None
    salary_raw: str | None
    years_exp_min: int | None
    skills_required: list[str] | None
    skills_nice: list[str] | None
    company_type: str | None
    red_flags: list[str] | None
    green_flags: list[str] | None
    summary_vi: str | None
    final_score: int | None
    status: JobStatus
    ingest_status: IngestStatus
    extraction_ver: str | None
    posted_at: date | None
    created_at: datetime


class JobDetail(JobSummary):
    raw_text: str
    rule_score: int | None
    ai_score: int | None


class JobPage(BaseModel):
    items: list[JobSummary]
    total: int
    page: int
    page_size: int


class JobIngestResult(BaseModel):
    """Response of POST /api/jobs and /reanalyze.

    `message` is set only when the JD was saved but AI analysis failed (HTTP 202), so the UI can
    say why and offer "Phân tích lại".
    """

    job: JobDetail
    message: str | None = None


class JobFilters(BaseModel):
    q: str | None = None
    min_score: int | None = Field(default=None, ge=0, le=100)
    level: str | None = None
    work_mode: str | None = None
    skill: str | None = None
    status: JobStatus | None = None
    source: str | None = None
    sort: JobSort = "-created_at"
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)
