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
        # Other numbers on the salary line must never be read as money.
        ("Up to $3,000 + 13th month salary", (None, 78)),
        ("$3,000 + 13th month salary", (78, 78)),
        ("Up to 2000 USD for 5+ years exp", (None, 52)),
        ("Upto $2000 gross, 2 years contract", (None, 52)),
        ("2000$+", (52, None)),
        # "/năm" only means yearly when it follows the amount.
        ("$1000 - $2000, review lương 2 lần/năm", (26, 52)),
        ("$30,000/year", (65, 65)),
        ("Annual salary: $30,000", (65, 65)),
        ("1,000.50 USD", (26, 26)),
        # Keywords only count right in front of the amount (review round 2).
        ("Lương tháng 13, annual bonus, up to $2000", (None, 52)),
        ("Annual leave 15 days; $2000/month", (52, 52)),
        ("Yearly package (gross): $36,000", (78, 78)),
        ("Over $2000", (52, None)),
        ("Max 2 năm OT/tháng, from $1500", (39, None)),
        ("Lên đến 2000 USD", (None, 52)),
        ("USD1500 - USD2500", (39, 65)),
        ("$50", (None, None)),  # below any real monthly salary → misread, not a number to store
    ],
)
def test_usd_salary_lines_seen_in_real_jds(raw: str, expected: tuple[int | None, int | None]) -> None:
    assert normalize_salary(raw, 20, 30, usd_vnd_rate=RATE) == expected


def test_vnd_salary_with_usd_equivalent_keeps_llm_vnd_values() -> None:
    assert normalize_salary("20 - 30 triệu (~$800 - $1,200)", 20, 30, usd_vnd_rate=RATE) == (20, 30)


@pytest.mark.parametrize("raw", ["Thương lượng", "Cạnh tranh", "Attractive", "thoả  thuận"])
def test_any_salary_text_without_digits_is_null(raw: str) -> None:
    assert normalize_salary(raw, 20, 30, usd_vnd_rate=RATE) == (None, None)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Up to 2000$", [2000.0]),
        ("Up to $3,000 + 13th month", [3000.0]),
        ("$2,000 - $3,500", [2000.0, 3500.0]),
        ("1.500 - 2.500 USD", [1500.0, 2500.0]),
        ("$2k-3.5k", [2000.0, 3500.0]),
        ("1,5k USD", [1500.0]),
    ],
)
def test_parse_usd_amounts_handles_separators_and_k(raw: str, expected: list[float]) -> None:
    assert parse_usd_amounts(raw) == expected
