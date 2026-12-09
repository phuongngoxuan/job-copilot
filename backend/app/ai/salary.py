"""Turns the salary the LLM extracted into million VND per month — with code, not the LLM.

Why: LLMs are unreliable at arithmetic and the exchange rate changes, so the prompt tells Claude to
copy the salary text verbatim (`salary_raw`) and leave USD amounts alone. This module reads the
numbers out of that text and converts them with `settings.usd_vnd_rate` (CLAUDE.md rule).
"""

import re
import unicodedata
from decimal import ROUND_HALF_UP, Decimal

# "Thoả thuận" has two common Unicode spellings (tone mark on o or on a), plus no-diacritics typing.
_NEGOTIABLE_RE = re.compile(r"th(?:ỏa|oả|oa) ?thu(?:ậ|a)n|negotiable|competitive", re.IGNORECASE)
_USD_RE = re.compile(r"\$|\busd\b|us\s?dollars?", re.IGNORECASE)
_YEARLY_RE = re.compile(r"\b(?:year|annum|annual|yearly|yr)\b|/\s*năm|mỗi năm|một năm", re.IGNORECASE)
# Hourly/daily rates would need assumptions about working hours — better null than a wrong number.
_UNSUPPORTED_PERIOD_RE = re.compile(r"\b(?:hour|hourly|hr|day|daily)\b|/\s*(?:giờ|ngày)", re.IGNORECASE)
_UPPER_ONLY_RE = re.compile(r"up\s*to|upto|max(?:imum)?|under|lên\s*(?:đến|tới)|tối\s*đa|đến", re.IGNORECASE)
_LOWER_ONLY_RE = re.compile(r"from|at\s*least|\bmin(?:imum)?\b|starting|trên|từ|\d\s*\$?\s*\+", re.IGNORECASE)
# A number like 2,000 / 2.000 / 1.5 / 1,5 optionally followed by k (thousand).
_AMOUNT_RE = re.compile(r"(\d+(?:[.,]\d+)*)\s*(k\b)?", re.IGNORECASE)

_MILLION = Decimal(1_000_000)


def parse_usd_amounts(raw: str) -> list[float]:
    """All amounts in the text, in USD, e.g. "$2k-3.5k" → [2000.0, 3500.0]."""
    amounts = []
    for number, k_suffix in _AMOUNT_RE.findall(raw):
        value = _parse_number(number)
        amounts.append(value * 1000 if k_suffix else value)
    return amounts


def _parse_number(text: str) -> float:
    # A separator followed by exactly 3 digits is a thousands separator in both "2,000" and the
    # Vietnamese "2.000"; anything else ("1.5", "1,5") is a decimal point.
    parts = re.split(r"[.,]", text)
    if len(parts) > 1 and all(len(p) == 3 for p in parts[1:]):
        return float("".join(parts))
    if len(parts) == 2:
        return float(f"{parts[0]}.{parts[1]}")
    return float(parts[0])


def _usd_to_million_vnd(usd: float, usd_vnd_rate: float) -> int:
    # Decimal(str(...)) avoids float noise; round half-up so 51.5 → 52 as people expect.
    million = Decimal(str(usd)) * Decimal(str(usd_vnd_rate)) / _MILLION
    return int(million.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _usd_range(raw: str, usd_vnd_rate: float) -> tuple[int | None, int | None]:
    if _UNSUPPORTED_PERIOD_RE.search(raw):
        return None, None
    amounts = parse_usd_amounts(raw)
    if not amounts:
        return None, None
    if _YEARLY_RE.search(raw):
        amounts = [a / 12 for a in amounts]
    converted = [_usd_to_million_vnd(a, usd_vnd_rate) for a in amounts]
    if len(converted) >= 2:
        low, high = sorted(converted[:2])
        return low, high
    (only,) = converted
    if _UPPER_ONLY_RE.search(raw):
        return None, only
    if _LOWER_ONLY_RE.search(raw):
        return only, None
    return only, only


def normalize_salary(
    salary_raw: str | None,
    llm_min: int | None,
    llm_max: int | None,
    *,
    usd_vnd_rate: float,
) -> tuple[int | None, int | None]:
    """Final (min, max) in million VND/month.

    - USD in the raw text → computed here from the text; the LLM's numbers are ignored.
    - "Thoả thuận"/negotiable with no number → (None, None), even if the LLM guessed.
    - Otherwise (VND) → the LLM's values, which are a unit read-off, not a currency conversion.
    """
    if not salary_raw:
        return llm_min, llm_max
    raw = unicodedata.normalize("NFC", salary_raw)
    has_digits = any(ch.isdigit() for ch in raw)
    if _NEGOTIABLE_RE.search(raw) and not has_digits:
        return None, None
    if _USD_RE.search(raw):
        return _usd_range(raw, usd_vnd_rate)
    return llm_min, llm_max
