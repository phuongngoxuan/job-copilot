"""Ingest and manage JDs (T-013): text/URL → dedupe → extract → normalize skills → save.

Two rules shape this module:
- A JD is never lost because the AI failed. The row is committed BEFORE the (slow, paid,
  fallible) Claude call, and a failure only flips `ingest_status` to "failed" — the user can
  re-run it later via `reanalyze_job`.
- Duplicates are detected on a hash of the *normalized* text before any AI call, so pasting the
  same JD twice (with different spacing/line endings) costs nothing. The unique constraint on
  `content_hash` is the real guarantee; the SELECT first is just the cheap, common path.

Raises domain exceptions (no HTTP here — services must not import fastapi); `api/jobs.py` maps
them to status codes.
"""

import hashlib
import logging
import re
import unicodedata
from collections.abc import Callable

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient, BudgetExceeded, LLMError
from app.ai.extract import PROMPT_VERSION, ExtractionError, extract_job
from app.ai.salary import parse_usd_amounts
from app.ai.schemas import JobExtraction
from app.db.models import Job, JobStatusEvent
from app.ingest.url_fetch import PASTE_HINT, FetchError, fetch_url_text
from app.schemas.job import JobCreate, JobDetail, JobFilters, JobIngestResult, JobPage, JobSummary, JobUpdate
from app.services.skill_normalizer import normalize, normalize_one

logger = logging.getLogger(__name__)

# Real JDs are 2–8k characters. The cap keeps one request's AI cost bounded and stays far below
# Postgres' 1 MB tsvector limit on the generated search_tsv column (T-010 review note).
MAX_TEXT_CHARS = 30_000
# Deliberate payload limit, checked before running regexes over the text. It can reject a JD
# that is mostly padding whitespace (would fit after normalization) — acceptable: such input is
# rare, and the user can trim it, while megabyte payloads would otherwise be processed in full.
_MAX_RAW_CHARS = MAX_TEXT_CHARS * 4

# Called lazily (inside the try in `_analyze`) because building the real client raises LLMError
# when no API key is configured — that must end as a saved "failed" JD, not a 500.
AIClientProvider = Callable[[], AIClient]

MSG_BUDGET = "Đã lưu JD nhưng hôm nay đã hết ngân sách AI. Bấm 'Phân tích lại' vào ngày mai."
MSG_AI_FAILED = "Đã lưu JD nhưng phân tích AI thất bại. Bấm 'Phân tích lại' để thử lại sau."

# Any whitespace except newline: text copied from web pages/Word is full of non-breaking and
# other Unicode spaces that should hash the same as a plain space.
_INLINE_SPACE_RE = re.compile(r"[^\S\n]+")
_BLANK_LINES_RE = re.compile(r"\n{3,}")

_SORT_COLUMNS = {"created_at": Job.created_at, "final_score": Job.final_score, "salary_max": Job.salary_max}


class JobServiceError(Exception):
    """Base for errors the API turns into a 4xx response; the message is user-facing."""


class DuplicateJobError(JobServiceError):
    def __init__(self, existing_id: int) -> None:
        super().__init__("JD này đã có trong hệ thống.")
        self.existing_id = existing_id


class JobTooLargeError(JobServiceError):
    def __init__(self) -> None:
        # Vietnamese thousands separator is ".", so "30.000" rather than "30,000".
        limit = f"{MAX_TEXT_CHARS:,}".replace(",", ".")
        super().__init__(f"JD quá dài (tối đa {limit} ký tự).")


class JobNotFoundError(JobServiceError):
    def __init__(self, job_id: int) -> None:
        super().__init__(f"Không tìm thấy JD #{job_id}.")
        self.job_id = job_id


def normalize_text(text: str) -> str:
    """Canonical form used for storage and hashing.

    NFC first: Vietnamese can be typed as precomposed "ể" or "e" + combining marks; without it the
    same JD pasted from two sources would hash differently and slip past duplicate detection.
    """
    text = unicodedata.normalize("NFC", text).replace("\r\n", "\n").replace("\r", "\n")
    lines = [_INLINE_SPACE_RE.sub(" ", line).strip() for line in text.split("\n")]
    return _BLANK_LINES_RE.sub("\n\n", "\n".join(lines)).strip()


def content_hash(normalized_text: str) -> str:
    return hashlib.sha256(normalized_text.encode("utf-8")).hexdigest()


async def ingest_job(session: AsyncSession, data: JobCreate, get_client: AIClientProvider) -> JobIngestResult:
    """Create a job from pasted text or a URL. `message` is set when the AI step failed.

    Raises DuplicateJobError, JobTooLargeError, or FetchError (from url_fetch, user-facing).
    """
    if data.url is not None and data.url.strip():
        source, source_url = "url", data.url.strip()
        # Always through url_fetch: it is the module that blocks internal IPs (SSRF).
        raw = await fetch_url_text(source_url)
        try:
            text = _prepare_text(raw)
        except JobTooLargeError:
            # A long page (navigation, related jobs…) is a fetch problem from the user's view:
            # same 422 + "paste the JD" hint as every other URL failure.
            raise FetchError(f"Trang quá dài để đọc tự động. {PASTE_HINT}.") from None
    else:
        source, source_url = "manual", None
        text = _prepare_text(data.text or "")

    digest = content_hash(text)
    existing_id = await _find_id_by_hash(session, digest)
    if existing_id is not None:
        raise DuplicateJobError(existing_id)

    job = Job(source=source, source_url=source_url, raw_text=text, content_hash=digest)
    try:
        # SAVEPOINT around the INSERT: if it hits the unique constraint only the savepoint is
        # rolled back, and the session stays usable for the lookup below.
        async with session.begin_nested():
            session.add(job)
    except IntegrityError:
        # Lost a race with a concurrent insert of the same JD: report it like any duplicate.
        existing_id = await _find_id_by_hash(session, digest)
        if existing_id is None:
            raise
        raise DuplicateJobError(existing_id) from None
    await session.commit()

    message = await _analyze(job, get_client)
    await session.commit()
    return JobIngestResult(job=JobDetail.model_validate(job), message=message)


async def reanalyze_job(session: AsyncSession, job_id: int, get_client: AIClientProvider) -> JobIngestResult:
    """Re-run extraction on the stored text (after an AI failure, or with a newer prompt).

    On failure the previous analysis is kept — only `ingest_status` says the last run failed.
    """
    job = await _get_or_raise(session, job_id)
    # End the read transaction before the AI call (up to minutes with retries): otherwise each
    # concurrent reanalyze holds an idle-in-transaction connection from the pool the whole time.
    await session.commit()
    message = await _analyze(job, get_client)
    await session.commit()
    return JobIngestResult(job=JobDetail.model_validate(job), message=message)


async def list_jobs(session: AsyncSession, filters: JobFilters) -> JobPage:
    conditions = _filter_conditions(filters)
    total = await session.scalar(select(func.count()).select_from(Job).where(*conditions)) or 0

    field = filters.sort.removeprefix("-")
    column = _SORT_COLUMNS[field]
    order = column.desc() if filters.sort.startswith("-") else column.asc()
    stmt = (
        select(Job)
        .where(*conditions)
        # Unscored/unsalaried jobs go last in both directions; id makes paging deterministic
        # when many rows share a value (e.g. created_at in one batch import).
        .order_by(order.nulls_last(), Job.id.desc())
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    )
    jobs = (await session.scalars(stmt)).all()
    return JobPage(
        items=[JobSummary.model_validate(job) for job in jobs],
        total=total,
        page=filters.page,
        page_size=filters.page_size,
    )


async def get_job(session: AsyncSession, job_id: int) -> JobDetail:
    return JobDetail.model_validate(await _get_or_raise(session, job_id))


async def update_job_status(session: AsyncSession, job_id: int, data: JobUpdate) -> JobDetail:
    job = await _get_or_raise(session, job_id)
    # Only a real change is a decision: re-sending the same status (double click, retry) would
    # otherwise add events that skew the triage KPIs (T-028).
    if data.status != job.status:
        session.add(JobStatusEvent(job_id=job.id, from_status=job.status, to_status=data.status))
        job.status = data.status
    await session.commit()
    return JobDetail.model_validate(job)


async def delete_job(session: AsyncSession, job_id: int) -> None:
    job = await _get_or_raise(session, job_id)
    await session.delete(job)
    await session.commit()


# ---- helpers ---------------------------------------------------------------------------------


def _prepare_text(raw: str) -> str:
    if len(raw) > _MAX_RAW_CHARS:
        raise JobTooLargeError
    text = normalize_text(raw)
    if len(text) > MAX_TEXT_CHARS:
        raise JobTooLargeError
    return text


async def _find_id_by_hash(session: AsyncSession, digest: str) -> int | None:
    return await session.scalar(select(Job.id).where(Job.content_hash == digest))


async def _get_or_raise(session: AsyncSession, job_id: int) -> Job:
    job = await session.get(Job, job_id)
    if job is None:
        raise JobNotFoundError(job_id)
    return job


async def _analyze(job: Job, get_client: AIClientProvider) -> str | None:
    """Fill `job` from Claude's extraction. Returns a user message on failure, None on success."""
    try:
        extraction = await extract_job(job.raw_text, get_client())
    except BudgetExceeded as exc:  # subclass of LLMError: must be caught first
        logger.warning("job %s: AI budget exceeded, saved as failed: %s", job.id, exc)
        job.ingest_status = "failed"
        return MSG_BUDGET
    except (LLMError, ExtractionError) as exc:
        logger.warning("job %s: AI extraction failed, saved as failed: %s", job.id, exc)
        job.ingest_status = "failed"
        return MSG_AI_FAILED
    except Exception:
        # Anything unexpected (e.g. a model missing from MODEL_PRICES → ValueError) must still
        # end as "failed", not leave the committed row stuck at "pending" behind a 500.
        logger.exception("job %s: unexpected error during AI extraction, saved as failed", job.id)
        job.ingest_status = "failed"
        return MSG_AI_FAILED
    _apply_extraction(job, extraction)
    job.ingest_status = "done"
    return None


def _apply_extraction(job: Job, extraction: JobExtraction) -> None:
    job.title = extraction.title
    job.company = extraction.company
    job.location = extraction.location
    job.work_mode = extraction.work_mode
    job.level = extraction.level
    job.salary_min = extraction.salary_min_million_vnd
    job.salary_max = extraction.salary_max_million_vnd
    job.salary_raw = extraction.salary_raw
    job.salary_currency = _original_currency(extraction)
    job.years_exp_min = extraction.years_exp_min
    # Normalized here (not trusted from the LLM) so filters like skill=React match every JD.
    job.skills_required = normalize(extraction.skills_required)
    job.skills_nice = normalize(extraction.skills_nice)
    job.company_type = extraction.company_type
    job.red_flags = extraction.red_flags
    job.green_flags = extraction.green_flags
    job.summary_vi = extraction.summary_vi
    job.extraction_ver = PROMPT_VERSION


def _original_currency(extraction: JobExtraction) -> str | None:
    """Currency the JD was posted in. Amounts are always stored in million VND regardless."""
    if extraction.salary_raw and parse_usd_amounts(extraction.salary_raw):
        return "USD"
    if extraction.salary_min_million_vnd is not None or extraction.salary_max_million_vnd is not None:
        return "VND"
    return None


def _filter_conditions(filters: JobFilters) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if filters.q and filters.q.strip():
        # plainto_tsquery accepts any user text (no tsquery syntax errors); 'simple' matches the
        # config of the generated search_tsv column.
        conditions.append(Job.search_tsv.op("@@")(func.plainto_tsquery("simple", filters.q.strip())))
    if filters.min_score is not None:
        conditions.append(Job.final_score >= filters.min_score)
    if filters.skill and filters.skill.strip():
        conditions.append(Job.skills_required.contains([normalize_one(filters.skill)]))
    for column, value in (
        (Job.level, filters.level),
        (Job.work_mode, filters.work_mode),
        (Job.status, filters.status),
        (Job.source, filters.source),
    ):
        if value is not None:
            conditions.append(column == value)
    return conditions
