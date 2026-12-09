"""Turns the salary the LLM extracted into million VND per month — with code, not the LLM.

Why: LLMs are unreliable at arithmetic and the exchange rate changes, so the prompt tells Claude to
copy the salary text verbatim (`salary_raw`) and leave USD amounts alone. This module reads the
USD amounts out of that text and converts them with `settings.usd_vnd_rate` (CLAUDE.md rule).

Only numbers attached to a currency marker ("$2,000", "2000 USD") or forming a range with one
("1500-2500 USD") count as money: salary lines routinely carry other numbers ("13th month",
"5+ years", "review 2 lần/năm") that must never become a salary.
"""

import re
import unicodedata
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

# (?![a-z]) instead of \b so "USD1500" (no space before the digits) is still USD.
_USD_RE = re.compile(r"\$|\busd(?![a-z])|\bus\s?dollars?\b", re.IGNORECASE)
# A VND figure in the text means the LLM's million-VND values are the primary salary; any USD
# amount alongside it is just an approximate equivalent ("20 - 30 triệu (~$800 - $1,200)").
_VND_RE = re.compile(r"triệu|\btr\b|\bvn[dđ]\b|\d\s*(?:đ|m)\b|million", re.IGNORECASE)

# 2,000 / 2.000 / 1.5 / 1,000.50, optionally followed by k (thousand).
_AMOUNT_RE = re.compile(r"(\d+(?:[.,]\d+)*)(?:\s*(k)\b)?", re.IGNORECASE)
_MARK_BEFORE_RE = re.compile(r"(?:\$|\busd)\s*$", re.IGNORECASE)
_MARK_AFTER_RE = re.compile(r"^\s*(?:\$|usd(?![a-z])|us\s?dollars?\b)", re.IGNORECASE)
# What may sit between the two ends of a range: "-", "–", "~", "to", "đến", with optional markers.
_RANGE_GAP_RE = re.compile(r"^\s*(?:\$|usd)?\s*(?:-|–|—|~|to|đến)\s*(?:\$|usd)?\s*$", re.IGNORECASE)

# Period is read right AFTER the amount ("$30,000/year"), never anywhere in the line, so that
# "review lương 2 lần/năm" does not turn a monthly salary into a yearly one.
_PERIOD_AFTER_RE = re.compile(
    r"^\s*(?:\$|usd)?\s*(?:/|per|a|mỗi|một)\s*(?P<unit>year|yr|annum|năm|hour|hr|h|giờ|day|ngày)\b",
    re.IGNORECASE,
)
_YEARLY_UNITS = {"year", "yr", "annum", "năm"}

# Keywords BEFORE the amount only count when they sit right in front of it (anchored with $ to
# the end of the prefix): "annual bonus, up to $2000" is monthly, "Annual salary: $30,000" is not.
_TAIL = r"\s*[:\-]?\s*(?:\$|usd)?\s*$"
_YEARLY_BEFORE_RE = re.compile(
    r"(?:\b(?:annual(?:ly)?|yearly)|lương\s+năm|thu\s+nhập\s+năm)"
    r"(?:\s+(?:salary|package|income|compensation))?(?:\s*\((?:gross|net)\))?" + _TAIL,
    re.IGNORECASE,
)
_UPPER_ONLY_RE = re.compile(
    r"(?:\bup\s*to|\bupto|\bmax(?:imum)?|\bunder|\bbelow|lên\s*(?:đến|tới)|tối\s*đa)" + _TAIL, re.IGNORECASE
)
_LOWER_ONLY_RE = re.compile(
    r"(?:\bfrom|\bat\s*least|\bmin(?:imum)?|\bstarting(?:\s+(?:from|at))?|\bover|\babove|trên|hơn|\btừ|>)"
    + _TAIL,
    re.IGNORECASE,
)
# "2000$+" means "at least 2000", but "$3,000 + 13th month" is a bonus, not a lower bound.
_PLUS_AFTER_RE = re.compile(r"^\s*(?:\$|usd)?\s*\+(?!\s*\d)", re.IGNORECASE)

# No real monthly IT salary is below this; a smaller "amount" means we misread the text.
_MIN_MONTHLY_USD = 100
_MILLION = Decimal(1_000_000)


@dataclass(frozen=True)
class _Amount:
    value: float
    start: int
    end: int
    marked: bool


def _parse_number(text: str) -> float:
    # The last separator is a decimal point unless exactly 3 digits follow it; every other
    # separator groups thousands. Covers "2,000", the Vietnamese "2.000", "1.5", "1,000.50".
    parts = re.split(r"[.,]", text)
    if len(parts) > 1 and len(parts[-1]) != 3:
        return float(f"{''.join(parts[:-1])}.{parts[-1]}")
    return float("".join(parts))


def _amounts(raw: str) -> list[_Amount]:
    found = []
    for match in _AMOUNT_RE.finditer(raw):
        value = _parse_number(match.group(1)) * (1000 if match.group(2) else 1)
        marked = bool(
            _MARK_BEFORE_RE.search(raw[: match.start()]) or _MARK_AFTER_RE.match(raw[match.end() :])
        )
        found.append(_Amount(value, match.start(), match.end(), marked))
    return found


def _salary_amounts(raw: str) -> list[_Amount]:
    """The 1 or 2 amounts that state the salary: the first marked one, plus its range partner."""
    amounts = _amounts(raw)
    for i, amount in enumerate(amounts):
        if not amount.marked:
            continue
        if i + 1 < len(amounts) and _RANGE_GAP_RE.match(raw[amount.end : amounts[i + 1].start]):
            return [amount, amounts[i + 1]]
        if i > 0 and _RANGE_GAP_RE.match(raw[amounts[i - 1].end : amount.start]):
            return [amounts[i - 1], amount]
        return [amount]
    return []


def parse_usd_amounts(raw: str) -> list[float]:
    """USD values stating the salary, e.g. "$2k-3.5k + 13th month" → [2000.0, 3500.0]."""
    return [a.value for a in _salary_amounts(raw)]


def _usd_to_million_vnd(usd: float, usd_vnd_rate: float) -> int:
    # Decimal(str(...)) avoids float noise; round half-up so 51.5 → 52 as people expect.
    million = Decimal(str(usd)) * Decimal(str(usd_vnd_rate)) / _MILLION
    return int(million.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _usd_range(raw: str, usd_vnd_rate: float) -> tuple[int | None, int | None]:
    amounts = _salary_amounts(raw)
    if not amounts:
        return None, None
    first, last = amounts[0], amounts[-1]
    period = _PERIOD_AFTER_RE.match(raw[last.end :])
    unit = period.group("unit").lower() if period else None
    if unit is not None and unit not in _YEARLY_UNITS:
        return None, None  # hourly/daily: converting needs a guess about hours worked
    yearly = unit is not None or bool(_YEARLY_BEFORE_RE.search(raw[: first.start]))
    monthly = [a.value / 12 if yearly else a.value for a in amounts]
    if min(monthly) < _MIN_MONTHLY_USD:
        return None, None
    converted = [_usd_to_million_vnd(v, usd_vnd_rate) for v in monthly]
    if len(converted) == 2:
        low, high = sorted(converted)
        return low, high
    (only,) = converted
    prefix = raw[: first.start]
    if _UPPER_ONLY_RE.search(prefix):
        return None, only
    if _LOWER_ONLY_RE.search(prefix) or _PLUS_AFTER_RE.match(raw[first.end :]):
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

    - No digit at all ("Thoả thuận", "Thương lượng", "Competitive"…) → (None, None), even if the
      LLM guessed numbers: with nothing to read, any number is invented.
    - A VND figure present → the LLM's values (reading "25 triệu" as 25 is a unit read-off, not a
      currency conversion).
    - USD only → computed here from the text; the LLM's numbers are ignored.
    """
    if not salary_raw:
        return llm_min, llm_max
    raw = unicodedata.normalize("NFC", salary_raw)
    if not any(ch.isdigit() for ch in raw):
        return None, None
    if _VND_RE.search(raw) or not _USD_RE.search(raw):
        return llm_min, llm_max
    return _usd_range(raw, usd_vnd_rate)
