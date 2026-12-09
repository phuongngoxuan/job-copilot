"""T-010 acceptance: the skill normalizer maps common spellings to one canonical name.

Why it matters: scoring and market stats group by skill name, so "ReactJS" in one JD and
"react" in another must count as the same skill.
"""

import unicodedata

import pytest

from app.services.skill_normalizer import ALIASES, normalize, normalize_one


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("ReactJS", "react"),
        ("React.js", "react"),
        ("react", "react"),
        ("Node", "nodejs"),
        ("NodeJS", "nodejs"),
        ("Node.js", "nodejs"),
        ("k8s", "kubernetes"),
        ("Postgres", "postgresql"),
        ("psql", "postgresql"),
        ("NestJS", "nestjs"),
        ("Nest.js", "nestjs"),
        ("Large Language Model", "llm"),
        ("Retrieval Augmented Generation", "rag"),
        ("Spring", "spring boot"),
        ("SpringBoot", "spring boot"),
        ("TS", "typescript"),
        ("JS", "javascript"),
        ("Golang", "go"),
        ("Vue.js", "vue"),
        ("Next.js", "nextjs"),
        ("Mongo", "mongodb"),
        ("AWS", "aws"),
        ("Amazon Web Services", "aws"),
        ("C#", "c#"),
        (".NET", ".net"),
        ("dotnet", ".net"),
        ("CI/CD", "ci/cd"),
    ],
)
def test_normalize_one_maps_alias_to_canonical(raw: str, expected: str) -> None:
    assert normalize_one(raw) == expected


def test_unknown_skill_is_lowercased_and_kept() -> None:
    # Unknown skills must survive: the alias table is deliberately incomplete and grows over time.
    assert normalize_one("Haskell") == "haskell"


def test_whitespace_is_trimmed_and_collapsed() -> None:
    assert normalize_one("  Spring   Boot \n") == "spring boot"


def test_ambiguous_abbreviation_is_not_guessed() -> None:
    # "TF" means TensorFlow in ML JDs but Terraform in DevOps JDs; a wrong mapping is worse
    # than leaving it unmapped.
    assert normalize_one("TF") == "tf"


def test_unicode_composed_and_decomposed_forms_are_equal() -> None:
    # Text pasted from macOS is often NFD; LLM output is NFC. They must dedupe to one skill.
    decomposed = unicodedata.normalize("NFD", "Tiếng Anh")
    assert normalize([decomposed, "Tiếng Anh"]) == ["tiếng anh"]


def test_normalize_removes_duplicates_after_mapping() -> None:
    assert normalize(["React", "ReactJS", "react.js"]) == ["react"]


def test_normalize_keeps_first_seen_order() -> None:
    assert normalize(["Python", "Node", "FastAPI", "nodejs"]) == ["python", "nodejs", "fastapi"]


def test_normalize_drops_empty_entries() -> None:
    assert normalize(["", "   ", "Docker"]) == ["docker"]


def test_normalize_empty_list() -> None:
    assert normalize([]) == []


def test_alias_table_has_about_80_entries() -> None:
    assert len(ALIASES) >= 80


def test_alias_keys_are_already_normalized() -> None:
    # A key with uppercase/extra spaces could never match, because lookups use the cleaned input.
    for key in ALIASES:
        assert key == " ".join(key.lower().split()), key


def test_canonical_names_are_fixed_points() -> None:
    # Normalizing twice must give the same result, otherwise stored skills would drift on re-save.
    for canonical in set(ALIASES.values()):
        assert normalize_one(canonical) == canonical, canonical
