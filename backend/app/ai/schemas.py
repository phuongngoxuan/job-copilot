"""Pydantic models for LLM outputs (design.md 8.2).

The same model is both the tool's `input_schema` (what Claude is told to produce) and the validator
for what it actually produced — one source of truth, so the prompt and the check can never drift.
"""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

WorkMode = Literal["onsite", "hybrid", "remote", "unknown"]
Level = Literal["intern", "fresher", "junior", "middle", "senior", "lead", "unknown"]
CompanyType = Literal["product", "outsource", "startup", "bank", "unknown"]


class JobExtraction(BaseModel):
    # forbid: an invented field is surfaced as a validation error the model must fix on retry,
    # instead of being dropped silently. No defaults anywhere: every field is "required" in the
    # tool schema, so Claude has to decide null/"unknown" explicitly rather than skip it.
    model_config = ConfigDict(extra="forbid")

    title: str = Field(description="Job title as written in the JD")
    company: str | None = Field(description="Company name; null if the JD hides it")
    location: str | None = Field(description="City/district, e.g. 'Hà Nội'; null if not stated")
    work_mode: WorkMode
    level: Level
    salary_min_million_vnd: int | None = Field(
        ge=0, description="Monthly minimum in MILLION VND, only for VND salaries; null for USD"
    )
    salary_max_million_vnd: int | None = Field(
        ge=0, description="Monthly maximum in MILLION VND, only for VND salaries; null for USD"
    )
    salary_raw: str | None = Field(description="Salary text copied verbatim from the JD")
    years_exp_min: int | None = Field(ge=0, le=50, description="Minimum years of experience")
    skills_required: list[str] = Field(description="Lowercase common names, e.g. 'react', 'nodejs'")
    skills_nice: list[str] = Field(description="Nice-to-have skills, same format")
    company_type: CompanyType
    red_flags: list[str] = Field(description="Real warning signs, each with a short quote")
    green_flags: list[str] = Field(description="Real positives, each with a short quote")
    summary_vi: str = Field(description="2–3 sentence summary in Vietnamese")

    @field_validator("title", "summary_vi")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("must not be blank")
        return value.strip()

    @model_validator(mode="after")
    def _min_not_above_max(self) -> Self:
        low, high = self.salary_min_million_vnd, self.salary_max_million_vnd
        if low is not None and high is not None and low > high:
            raise ValueError(f"salary_min_million_vnd ({low}) > salary_max_million_vnd ({high})")
        return self


MAX_STORY_SUGGESTIONS = 5


class StoryAssessment(BaseModel):
    """Claude's judgement of one STAR story (T-030a). Length is NOT asked: code counts words."""

    model_config = ConfigDict(extra="forbid")

    has_metrics: bool = Field(
        description="True if Result/Metrics contain at least one concrete measured number "
        "(%, ms, users, VND, time saved...). Vague words like 'faster' do not count."
    )
    has_personal_role: bool = Field(
        description="True if it is clear what the narrator personally did ('tôi'/'I'), "
        "not only what 'we'/'the team' did."
    )
    suggestions: list[str] = Field(
        description="0-5 short hints in Vietnamese on what to add or cut. Never rewrite the story.",
    )

    @field_validator("suggestions")
    @classmethod
    def _drop_blank_then_cap(cls, values: list[str]) -> list[str]:
        # Blanks dropped before counting: 5 real hints plus a stray " " must not cost a retry.
        cleaned = [v.strip() for v in values if v.strip()]
        if len(cleaned) > MAX_STORY_SUGGESTIONS:
            raise ValueError(f"at most {MAX_STORY_SUGGESTIONS} suggestions, got {len(cleaned)}")
        return cleaned
