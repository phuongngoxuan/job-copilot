"""Alembic environment: wires migrations to the app's settings and ORM metadata."""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings
from app.db import models  # noqa: F401  # import registers every table on Base.metadata
from app.db.base import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# The test suite passes the test DB's URL programmatically (tests/conftest.py) so it can keep
# jobcopilot_test migrated without touching DATABASE_URL; the CLI path uses the settings.
database_url = config.attributes.get("database_url") or get_settings().database_url
if not database_url:
    raise RuntimeError("DATABASE_URL is not set; Alembic needs it to run migrations.")
config.set_main_option("sqlalchemy.url", database_url)

# Autogenerate compares the database against every model registered on Base.metadata.
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Emit SQL to stdout instead of connecting (`alembic upgrade head --sql`)."""
    context.configure(
        url=database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        # Migrations are one-off; a pool would only keep idle connections around.
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
