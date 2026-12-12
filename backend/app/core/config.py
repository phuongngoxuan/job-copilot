"""Application settings, read from environment variables (and an optional `.env` file)."""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # `.env` is a convenience for local dev only; missing file is fine and real env vars win.
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: Literal["dev", "test", "prod"] = "dev"
    log_level: str = "INFO"

    # Empty means "not configured": the app still boots and /health reports db="unconfigured".
    database_url: str = ""
    # Dedicated test database (jobcopilot_test) so tests never touch dev data. Empty falls back
    # to `database_url` — CI only sets DATABASE_URL (already pointed at jobcopilot_test there).
    test_database_url: str = ""

    # Optional so the API can start (and tests run) without a key; the AI client checks it when used.
    anthropic_api_key: SecretStr = SecretStr("")
    model_fast: str = "claude-haiku-5-5"
    model_smart: str = "claude-sonnet-5-5"
    ai_daily_budget_usd: float = 1.0

    app_password: SecretStr = SecretStr("")

    # VND per 1 USD. Salaries are stored in million VND, so 1 USD = usd_vnd_rate / 1_000_000 million VND.
    usd_vnd_rate: float = 26_000


@lru_cache
def get_settings() -> Settings:
    # Cached so env/.env is parsed once per process; tests build `Settings(...)` directly instead.
    return Settings()
