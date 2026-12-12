"""ORM models. Each table mirrors docs/design.md section 6."""

from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    CHAR,
    CheckConstraint,
    Computed,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

JOB_STATUSES = ("new", "saved", "ignored")
JOB_INGEST_STATUSES = ("pending", "done", "failed")

# 'simple' (not 'english') because JDs mix Vietnamese and English: an English stemmer would
# mangle Vietnamese words, and Postgres ships no Vietnamese config. Only immutable expressions
# are allowed in a generated column, hence coalesce + `||` rather than concat_ws().
JOB_SEARCH_TSV_EXPR = (
    "to_tsvector('simple'::regconfig, "
    "coalesce(title, '') || ' ' || coalesce(company, '') || ' ' || coalesce(raw_text, ''))"
)


def _in_check(column: str, values: tuple[str, ...]) -> str:
    # Only ever called with the module constants above, never user input, so inlining is safe.
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class Job(Base):
    """A job description (JD) and everything extracted from it — design.md 6.1.

    Salaries are stored in million VND per month (int); conversion happens in code, never by the LLM.
    """

    __tablename__ = "jobs"
    __table_args__ = (
        # sha256 of the normalized text → duplicate JDs are rejected by the DB, not just by app code.
        # Named explicitly so it matches migration 0004 and autogenerate sees no drift.
        UniqueConstraint("content_hash", name="uq_jobs_content_hash"),
        Index("ix_jobs_skills_required", "skills_required", postgresql_using="gin"),
        Index("ix_jobs_search_tsv", "search_tsv", postgresql_using="gin"),
        # DB-level guard as well as API validation: a typo'd status written by a script or a
        # future service would otherwise silently drop the job out of every Inbox filter.
        CheckConstraint(_in_check("status", JOB_STATUSES), name="ck_jobs_status"),
        CheckConstraint(_in_check("ingest_status", JOB_INGEST_STATUSES), name="ck_jobs_ingest_status"),
    )
    # Fetch DB-generated values (status, created_at, search_tsv…) via RETURNING on flush: under
    # AsyncSession, reading an unloaded attribute later would raise MissingGreenlet.
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(30))
    source_url: Mapped[str | None] = mapped_column(Text)
    raw_text: Mapped[str] = mapped_column(Text)
    content_hash: Mapped[str] = mapped_column(CHAR(64))
    title: Mapped[str | None] = mapped_column(Text)
    company: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(Text)
    work_mode: Mapped[str | None] = mapped_column(String(10))
    level: Mapped[str | None] = mapped_column(String(15))
    salary_min: Mapped[int | None] = mapped_column(Integer)
    salary_max: Mapped[int | None] = mapped_column(Integer)
    salary_currency: Mapped[str | None] = mapped_column(String(3))
    salary_raw: Mapped[str | None] = mapped_column(Text)
    years_exp_min: Mapped[int | None] = mapped_column(SmallInteger)
    skills_required: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    skills_nice: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    company_type: Mapped[str | None] = mapped_column(String(15))
    red_flags: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    green_flags: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    summary_vi: Mapped[str | None] = mapped_column(Text)
    rule_score: Mapped[int | None] = mapped_column(SmallInteger)
    ai_score: Mapped[int | None] = mapped_column(SmallInteger)
    final_score: Mapped[int | None] = mapped_column(SmallInteger)
    fit_analysis: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    extraction_ver: Mapped[str | None] = mapped_column(String(20))
    posted_at: Mapped[date | None] = mapped_column(Date)
    # Not in design 6.1's SQL but required by T-010: Inbox triage state and AI-ingest state
    # (a JD is saved even when extraction fails, so it can be re-analyzed later — T-013).
    status: Mapped[str] = mapped_column(String(10), server_default="new")
    ingest_status: Mapped[str] = mapped_column(String(10), server_default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Generated column instead of a trigger: Postgres keeps it in sync on every INSERT/UPDATE
    # with no extra code to maintain, and the app can never write a stale value into it.
    search_tsv: Mapped[str | None] = mapped_column(TSVECTOR, Computed(JOB_SEARCH_TSV_EXPR, persisted=True))


class JobStatusEvent(Base):
    """One Inbox triage change of a job (new → saved/ignored, …) — T-028, source of KPIs U1/U2.

    Append-only, like application_events. U1 times job.created_at → its first event out of "new".
    """

    __tablename__ = "job_status_events"
    __table_args__ = (
        CheckConstraint(_in_check("to_status", JOB_STATUSES), name="ck_job_status_events_to_status"),
    )
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), index=True)
    from_status: Mapped[str] = mapped_column(String(10))
    to_status: Mapped[str] = mapped_column(String(10))
    # The app's should_apply suggestion at decision time (U2: did the user agree?). A snapshot, not
    # a join to jobs: re-analysing a JD later must not rewrite what the user was shown back then.
    # Always NULL until scoring with should_apply exists (T-023).
    suggested_apply: Mapped[bool | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


PROFILE_ID = 1


class Profile(Base):
    """The one user's profile — design.md 6.1. Exactly one row (id = PROFILE_ID).

    Single-user app, so a CHECK on the id (not app code alone) guarantees no second profile can
    ever appear and make "which profile does scoring use?" ambiguous.
    """

    __tablename__ = "profile"
    __table_args__ = (CheckConstraint(f"id = {PROFILE_ID}", name="ck_profile_single_row"),)
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    full_cv_text: Mapped[str | None] = mapped_column(Text)
    # [{"name": "react", "level": 4}] — names already normalized by skill_normalizer.
    skills: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, server_default="[]")
    target_roles: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}")
    salary_expect_min: Mapped[int | None] = mapped_column(Integer)  # million VND / month
    preferred_locations: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}")
    preferred_company_types: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}")
    dealbreakers: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}")
    # profile_service's upsert sets updated_at itself (Core INSERT…ON CONFLICT bypasses
    # onupdate); onupdate stays as a safety net for any future plain ORM update.
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Story(Base):
    """One STAR project story — design.md 6.1, the source the interview-prep RAG retrieves from.

    No `embedding` column yet: it is added by T-031 together with the embedder that fills it, so
    this table never holds a vector column that nothing writes (and no pgvector type is needed yet).
    """

    __tablename__ = "stories"
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[int] = mapped_column(primary_key=True)
    project: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    situation: Mapped[str | None] = mapped_column(Text)
    task: Mapped[str | None] = mapped_column(Text)
    action: Mapped[str | None] = mapped_column(Text)
    result: Mapped[str | None] = mapped_column(Text)
    metrics: Mapped[str | None] = mapped_column(Text)
    tech: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}")
    tags: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Not in design 6.1: T-031 must know which stories changed since they were last embedded.
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


# Order matters: the first five are the pipeline the funnel measures, in sequence (design 6.1).
APPLICATION_STATUSES = ("saved", "applied", "screening", "interview", "offer", "rejected", "ghosted")


class Application(Base):
    """One job the user is pursuing — design.md 6.1, plus the columns the tracker needs (T-024)."""

    __tablename__ = "applications"
    __table_args__ = (
        # One application per JD: the Kanban shows one card per job, and a second row would split
        # its history and count it twice in the funnel.
        UniqueConstraint("job_id", name="uq_applications_job_id"),
        CheckConstraint(_in_check("status", APPLICATION_STATUSES), name="ck_applications_status"),
    )
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[int] = mapped_column(primary_key=True)
    # NOT NULL (design allowed NULL): an application without a JD has nothing to show on its card.
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(15), server_default="saved")
    applied_at: Mapped[date | None] = mapped_column(Date)
    next_step: Mapped[str | None] = mapped_column(Text)
    next_date: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    # Not in design 6.1: the Kanban card shows "days in current status" (red after 14 days,
    # ui-spec 4.5). updated_at would not do — editing a note must not reset that counter.
    status_changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    # lazy="raise": under AsyncSession an implicit lazy load fails with MissingGreenlet anyway;
    # raising makes a forgotten selectinload() an obvious error instead of a confusing one.
    job: Mapped[Job] = relationship(lazy="raise")
    events: Mapped[list["ApplicationEvent"]] = relationship(
        # The DB's ON DELETE CASCADE removes the history (passive_deletes); without the "delete"
        # cascade SQLAlchemy would instead try to NULL each loaded event's application_id.
        lazy="raise",
        order_by="ApplicationEvent.id",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class ApplicationEvent(Base):
    """One status change of an application (T-024) — the history behind the funnel and KPIs.

    Append-only. The first event of every application has from_status NULL (its creation), so
    "which stages did it pass through" is answered from this table alone.
    """

    __tablename__ = "application_events"
    __table_args__ = (
        CheckConstraint(_in_check("to_status", APPLICATION_STATUSES), name="ck_application_events_to_status"),
    )
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    from_status: Mapped[str | None] = mapped_column(String(15))
    to_status: Mapped[str] = mapped_column(String(15))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AiCall(Base):
    """One row per `AIClient.call()` (not per retry attempt) — the source for cost tracking (U10)."""

    __tablename__ = "ai_calls"

    id: Mapped[int] = mapped_column(primary_key=True)
    task: Mapped[str] = mapped_column(String(40))
    model: Mapped[str] = mapped_column(String(40))
    prompt_version: Mapped[str | None] = mapped_column(String(30))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_read_tokens: Mapped[int] = mapped_column(Integer, default=0)
    # Not in the original design table: cache writes are billed at a premium (~1.25× input), so
    # without this column the stored cost could not be re-derived/audited from the token counts.
    cache_write_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[Decimal] = mapped_column(Numeric(10, 6), default=Decimal(0))
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    success: Mapped[bool]
    error: Mapped[str | None] = mapped_column(Text)
    # Indexed: the budget guard sums today's cost before every single call.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
