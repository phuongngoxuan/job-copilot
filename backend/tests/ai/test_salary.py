"""Tests for app/ai/salary.py — currency conversion is done by code, never by the LLM (T-011)."""

import pytest

from app.ai.salary import normalize_salary, parse_usd_amounts

RATE = 26_000  # VND per USD; 1000 USD = 26 million VND


def test_up_to_2000_usd_sets_only_max_converted_with_rate() -> None:
    # Acceptance: "Up to 2000$" → salary_max đúng theo USD_VND_RATE
    assert normalize_salary("Up to 2000$", None, None, usd_vnd_rate=RATE) == (None, 52)


def test_conversion_follows_configured_rate() -> None:
    assert normalize_salary("Up to 2000$", None, None, usd_vnd_rate=25_000) == (None, 50)


@pytest.mark.parametrize("raw", ["Thoả thuận", "Thỏa thuận", "lương thoả thuận", "Negotiable", "Competitive"])
def test_negotiable_salary_is_null(raw: str) -> None:
    # Acceptance: "Thoả thuận" → null — even if the LLM invented numbers.
    assert normalize_salary(raw, 20, 30, usd_vnd_rate=RATE) == (None, None)


def test_usd_range_overrides_whatever_the_llm_put_in_min_max() -> None:
    raw = "$2,000 - $3,500 per month (gross)"
    assert normalize_salary(raw, 2000, 3500, usd_vnd_rate=RATE) == (52, 91)


def test_vnd_values_from_llm_are_kept() -> None:
    assert normalize_salary("lên đến 45 triệu/tháng", None, 45, usd_vnd_rate=RATE) == (None, 45)


def test_no_salary_at_all() -> None:
    assert normalize_salary(None, None, None, usd_vnd_rate=RATE) == (None, None)


def test_usd_per_year_is_converted_to_monthly() -> None:
    assert normalize_salary("USD 24,000 - 36,000 per year", None, None, usd_vnd_rate=RATE) == (52, 78)


def test_usd_from_sets_only_min() -> None:
    assert normalize_salary("From 1500 USD", None, None, usd_vnd_rate=RATE) == (39, None)


def test_usd_hourly_is_not_guessed() -> None:
    assert normalize_salary("$25/hour", None, None, usd_vnd_rate=RATE) == (None, None)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Up to 2000$", [2000.0]),
        ("$2,000 - $3,500", [2000.0, 3500.0]),
        ("1.500 - 2.500 USD", [1500.0, 2500.0]),
        ("$2k-3.5k", [2000.0, 3500.0]),
        ("1,5k USD", [1500.0]),
    ],
)
def test_parse_usd_amounts_handles_separators_and_k(raw: str, expected: list[float]) -> None:
    assert parse_usd_amounts(raw) == expected
