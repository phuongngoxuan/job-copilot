"""Tests for app settings: defaults and environment overrides."""

import pytest

from app.core.config import Settings, get_settings

CONFIG_ENV_VARS = [
    "DATABASE_URL",
    "TEST_DATABASE_URL",
    "ANTHROPIC_API_KEY",
    "MODEL_FAST",
    "MODEL_SMART",
    "APP_PASSWORD",
    "AI_DAILY_BUDGET_USD",
    "USD_VND_RATE",
    "APP_ENV",
]


@pytest.fixture
def clean_env(monkeypatch: pytest.MonkeyPatch) -> pytest.MonkeyPatch:
    # CI exports DATABASE_URL/APP_ENV; clear them so defaults are really tested.
    for name in CONFIG_ENV_VARS:
        monkeypatch.delenv(name, raising=False)
    return monkeypatch


def test_defaults(clean_env: pytest.MonkeyPatch) -> None:
    settings = Settings(_env_file=None)

    assert settings.database_url == ""
    assert settings.test_database_url == ""
    assert settings.anthropic_api_key.get_secret_value() == ""
    assert settings.model_fast == "claude-haiku-5-5"
    assert settings.model_smart == "claude-sonnet-5-5"
    assert settings.app_password.get_secret_value() == ""
    assert settings.ai_daily_budget_usd == 1.0
    assert settings.usd_vnd_rate > 0
    assert settings.app_env == "dev"


def test_env_override(clean_env: pytest.MonkeyPatch) -> None:
    clean_env.setenv("DATABASE_URL", "postgresql+psycopg://u:p@db:5432/app")
    clean_env.setenv("TEST_DATABASE_URL", "postgresql+psycopg://u:p@db:5432/app_test")
    clean_env.setenv("ANTHROPIC_API_KEY", "sk-test-not-real")
    clean_env.setenv("MODEL_FAST", "fast-model")
    clean_env.setenv("AI_DAILY_BUDGET_USD", "2.5")
    clean_env.setenv("USD_VND_RATE", "25000")
    clean_env.setenv("APP_ENV", "test")

    settings = Settings(_env_file=None)

    assert settings.database_url == "postgresql+psycopg://u:p@db:5432/app"
    assert settings.test_database_url == "postgresql+psycopg://u:p@db:5432/app_test"
    assert settings.anthropic_api_key.get_secret_value() == "sk-test-not-real"
    assert settings.model_fast == "fast-model"
    assert settings.ai_daily_budget_usd == 2.5
    assert settings.usd_vnd_rate == 25000
    assert settings.app_env == "test"


def test_secrets_are_masked_in_repr(clean_env: pytest.MonkeyPatch) -> None:
    clean_env.setenv("ANTHROPIC_API_KEY", "sk-test-not-real")

    settings = Settings(_env_file=None)

    assert "sk-test-not-real" not in repr(settings)


def test_get_settings_is_cached() -> None:
    assert get_settings() is get_settings()
