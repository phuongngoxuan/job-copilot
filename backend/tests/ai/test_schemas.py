"""Tests for app/ai/schemas.py — the contract between the LLM tool call and our code."""

from typing import Any

import pytest
from pydantic import ValidationError

from app.ai.schemas import JobExtraction


def _data(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "title": "Backend Developer",
        "company": "ACME",
        "location": "Hà Nội",
        "work_mode": "onsite",
        "level": "middle",
        "salary_min_million_vnd": 20,
        "salary_max_million_vnd": 30,
        "salary_raw": "20 - 30 triệu",
        "years_exp_min": 2,
        "skills_required": ["nodejs"],
        "skills_nice": [],
        "company_type": "outsource",
        "red_flags": [],
        "green_flags": [],
        "summary_vi": "Tóm tắt.",
    }
    data.update(overrides)
    return data


def test_valid_data_parses() -> None:
    assert JobExtraction.model_validate(_data()).level == "middle"


@pytest.mark.parametrize(
    "overrides",
    [
        {"work_mode": "office"},
        {"level": "rockstar"},
        {"company_type": "agency"},
        {"salary_min_million_vnd": -1},
        {"years_exp_min": -2},
        {"salary_min_million_vnd": 40, "salary_max_million_vnd": 30},
        {"title": "  "},
    ],
)
def test_invalid_values_are_rejected(overrides: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        JobExtraction.model_validate(_data(**overrides))


def test_unknown_fields_are_rejected() -> None:
    # extra="forbid": a hallucinated field is an error the LLM gets to fix, not silently dropped.
    with pytest.raises(ValidationError):
        JobExtraction.model_validate(_data(salary_usd=2000))


def test_tool_schema_has_no_unresolved_refs() -> None:
    schema = JobExtraction.model_json_schema()
    assert "$defs" not in schema
    assert set(schema["required"]) == set(JobExtraction.model_fields)
