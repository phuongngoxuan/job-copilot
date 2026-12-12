"""Request/response models for /api/stories (T-030a)."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

MAX_HEADING_CHARS = 200
# One STAR section spoken aloud is 30–60 s; 5k characters is far past that and only stops abuse.
MAX_SECTION_CHARS = 5_000
MAX_METRICS_CHARS = 500
MAX_LIST_ITEMS = 30

Heading = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_HEADING_CHARS)]
Label = Annotated[str, StringConstraints(max_length=60)]


def _blank_to_none(value: str | None) -> str | None:
    # An editor's empty textarea sends "" — stored as NULL so "has no Result" has one meaning.
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class StoryIn(BaseModel):
    """Body of POST and PUT /api/stories — PUT is a full replacement, like the profile form.

    The editor always holds every field, so replacing everything keeps the contract trivial:
    what the form shows is exactly what gets stored.
    """

    model_config = ConfigDict(extra="forbid")

    project: Heading
    title: Heading
    situation: str | None = Field(default=None, max_length=MAX_SECTION_CHARS)
    task: str | None = Field(default=None, max_length=MAX_SECTION_CHARS)
    action: str | None = Field(default=None, max_length=MAX_SECTION_CHARS)
    result: str | None = Field(default=None, max_length=MAX_SECTION_CHARS)
    metrics: str | None = Field(default=None, max_length=MAX_METRICS_CHARS)
    # Normalized by the service with the same skill_normalizer as JDs, so "ReactJS" in a story
    # and "react" in a JD can be matched later (interview prep).
    tech: list[Label] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    tags: list[Label] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)

    @field_validator("situation", "task", "action", "result", "metrics")
    @classmethod
    def _clean_section(cls, value: str | None) -> str | None:
        return _blank_to_none(value)

    @field_validator("tags")
    @classmethod
    def _clean_tags(cls, values: list[str]) -> list[str]:
        # Lowercased: tags are filter keys ({leadership, conflict, …}); "Leadership" and
        # "leadership" must not become two filters.
        result: list[str] = []
        for value in values:
            tag = " ".join(value.split()).casefold()
            if tag and tag not in result:
                result.append(tag)
        return result


class StoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project: str
    title: str
    situation: str | None
    task: str | None
    action: str | None
    result: str | None
    metrics: str | None
    tech: list[str]
    tags: list[str]
    created_at: datetime
    updated_at: datetime


StoryIssueKind = Literal["missing_metrics", "missing_personal_role", "too_long"]


class StoryIssue(BaseModel):
    kind: StoryIssueKind
    message: str


class StoryReview(BaseModel):
    """Result of POST /api/stories/{id}/review — suggestions only, the story is never changed."""

    issues: list[StoryIssue]
    suggestions: list[str]
    # Words in Situation+Task+Action+Result — shown next to the limit so "too long" is concrete.
    word_count: int
    word_limit: int
