"""Unit test for the pgvector migration's SQL, independent of a live database.

The real round trip (`alembic upgrade head && downgrade -1 && upgrade head` against the
actual dev/test Postgres instances) is run as a separate command — see CI's "Migrations
apply cleanly" step and the task's checklist — because it needs a real connection and
mutates real state. This test just locks down *what SQL the migration issues*, so a typo
in the extension name or a forgotten `IF NOT EXISTS`/`IF EXISTS` guard fails fast in pytest.
"""

import importlib.util
from pathlib import Path
from types import ModuleType
from unittest.mock import patch


def _load_migration(filename: str) -> ModuleType:
    # Loaded by file path (not `import`/`import_module`): this repo's own `alembic/` directory
    # shares its name with the installed `alembic` *library* package, so a dotted import like
    # "alembic.versions.0002_enable_pgvector" would be ambiguous with that real package.
    path = Path(__file__).resolve().parent.parent / "alembic" / "versions" / f"{filename}.py"
    spec = importlib.util.spec_from_file_location(filename, path)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


migration = _load_migration("0002_enable_pgvector")


def test_upgrade_creates_vector_extension_idempotently() -> None:
    with patch.object(migration, "op") as mock_op:
        migration.upgrade()

    mock_op.execute.assert_called_once_with("CREATE EXTENSION IF NOT EXISTS vector")


def test_downgrade_drops_vector_extension_idempotently() -> None:
    with patch.object(migration, "op") as mock_op:
        migration.downgrade()

    mock_op.execute.assert_called_once_with("DROP EXTENSION IF EXISTS vector")


def test_revision_chains_after_baseline() -> None:
    assert migration.revision == "0002"
    assert migration.down_revision == "0001"
