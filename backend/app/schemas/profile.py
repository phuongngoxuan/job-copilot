"""Request/response models for /api/profile (T-020a)."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

# A CV pasted as text is a few thousand characters; the cap only stops absurd payloads.
MAX_CV_CHARS = 50_000
MAX_LIST_ITEMS = 50

SkillName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
ShortText = Annotated[str, StringConstraints(max_length=120)]


class SkillLevel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: SkillName
    # 1 = đã học qua … 5 = thành thạo, dùng hằng ngày (ui-spec 4.12).
    level: int = Field(ge=1, le=5)


class ProfileIn(BaseModel):
    """Body of PUT /api/profile — a full replacement, not a patch.

    Full replace keeps the contract trivial for the single form that edits it: what the form
    shows is exactly what gets stored.
    """

    model_config = ConfigDict(extra="forbid")

    full_cv_text: str | None = Field(default=None, max_length=MAX_CV_CHARS)
    skills: list[SkillLevel] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    target_roles: list[ShortText] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    # Million VND per month. Must be > 0 when given; None = "chưa đặt".
    salary_expect_min: int | None = Field(default=None, gt=0, le=10_000)
    preferred_locations: list[ShortText] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    preferred_company_types: list[ShortText] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    dealbreakers: list[ShortText] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)

    @field_validator("target_roles", "preferred_locations", "preferred_company_types", "dealbreakers")
    @classmethod
    def _clean_text_list(cls, values: list[str]) -> list[str]:
        # Tag inputs easily produce blanks and repeats; dropping them here keeps the stored
        # lists clean for scoring (a duplicate dealbreaker would otherwise count twice).
        # Case-insensitive ("Remote" == "remote"); the first spelling the user typed is kept.
        result: list[str] = []
        seen: set[str] = set()
        for value in values:
            cleaned = " ".join(value.split())
            key = cleaned.casefold()
            if cleaned and key not in seen:
                seen.add(key)
                result.append(cleaned)
        return result


class SkillOut(BaseModel):
    """A stored skill. No input constraints on purpose: the name is the *normalized* form, which
    can be longer than what the user typed (e.g. "İ".lower() is two code points)."""

    name: str
    level: int


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    full_cv_text: str | None = None
    skills: list[SkillOut] = Field(default_factory=list)
    target_roles: list[str] = Field(default_factory=list)
    salary_expect_min: int | None = None
    preferred_locations: list[str] = Field(default_factory=list)
    preferred_company_types: list[str] = Field(default_factory=list)
    dealbreakers: list[str] = Field(default_factory=list)
    # None until the profile is saved for the first time — the UI shows "chưa có hồ sơ".
    updated_at: datetime | None = None
