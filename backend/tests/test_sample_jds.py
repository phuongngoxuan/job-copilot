"""T-005a: kiểm bộ JD mẫu ở `tests/data/jds/`.

Bộ JD này là dữ liệu đầu vào cho test của các task sau (T-010 normalizer, T-011 trích xuất,
T-014 prompt injection, T-005b seed). Test ở đây giữ cho bộ dữ liệu không bị "mòn" dần khi
ai đó sửa/xoá file: đủ số lượng, đủ hai ngôn ngữ, và có các ca lương khó (USD, "Thoả thuận").
Ngôn ngữ được nhận diện từ NỘI DUNG (dấu tiếng Việt), không tin vào tên file.
"""

import re
from pathlib import Path

JDS_DIR = Path(__file__).parent / "data" / "jds"

# Ký tự chỉ có trong tiếng Việt (nguyên âm có dấu + đ). Tiếng Anh thuần không có các ký tự này.
VIETNAMESE_CHARS = re.compile(
    r"[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]",
    re.IGNORECASE,
)
# Lương ghi bằng USD: "$2,000", "2000 USD", "USD 1,500"...
USD_SALARY = re.compile(r"\$\s?\d|\d[\d,.]*\s?USD|USD\s?\d", re.IGNORECASE)
# "Thoả thuận" có hai cách đặt dấu phổ biến (thoả / thỏa) — chấp nhận cả hai.
NEGOTIABLE = re.compile(r"th(oả|ỏa)\s+thuận", re.IGNORECASE)

MIN_VIETNAMESE_CHAR_RATIO = 0.02


def _load_jds() -> dict[str, str]:
    return {p.name: p.read_text(encoding="utf-8") for p in sorted(JDS_DIR.glob("*.txt"))}


def _is_vietnamese(text: str) -> bool:
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return False
    return len(VIETNAMESE_CHARS.findall(text)) / len(letters) >= MIN_VIETNAMESE_CHAR_RATIO


def _is_english(text: str) -> bool:
    return VIETNAMESE_CHARS.search(text) is None


def test_has_exactly_ten_sample_jds() -> None:
    assert len(_load_jds()) == 10


def test_sample_jds_are_non_empty_utf8_text() -> None:
    for name, text in _load_jds().items():
        # Một JD thật luôn có vài đoạn (mô tả, yêu cầu, quyền lợi) — file quá ngắn là file hỏng.
        assert len(text.strip()) >= 300, f"{name} quá ngắn"


def test_at_least_four_vietnamese_jds() -> None:
    vietnamese = [n for n, t in _load_jds().items() if _is_vietnamese(t)]
    assert len(vietnamese) >= 4, vietnamese


def test_at_least_four_english_jds() -> None:
    english = [n for n, t in _load_jds().items() if _is_english(t)]
    assert len(english) >= 4, english


def test_some_jd_states_salary_in_usd() -> None:
    assert any(USD_SALARY.search(t) for t in _load_jds().values())


def test_some_jd_has_negotiable_salary() -> None:
    assert any(NEGOTIABLE.search(t) for t in _load_jds().values())


def test_language_detection_helpers() -> None:
    # Chứng minh bộ nhận diện không đếm nhầm: một câu Việt và một câu Anh cố định.
    assert _is_vietnamese("Chúng tôi đang tìm lập trình viên Python có kinh nghiệm.")
    assert not _is_english("Chúng tôi đang tìm lập trình viên Python có kinh nghiệm.")
    assert _is_english("We are looking for an experienced Python developer.")
    assert not _is_vietnamese("We are looking for an experienced Python developer.")


def test_salary_patterns() -> None:
    assert USD_SALARY.search("Salary: $1,500 - $2,500 gross")
    assert USD_SALARY.search("Up to 3000 USD")
    assert not USD_SALARY.search("Lương: 25 - 35 triệu VND")
    assert NEGOTIABLE.search("Mức lương: Thoả thuận")
    assert NEGOTIABLE.search("Lương thỏa thuận theo năng lực")
