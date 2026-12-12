-- Runs automatically on first container start (mounted into
-- /docker-entrypoint-initdb.d/ by docker-compose.dev.yml), after Postgres has already created
-- the POSTGRES_DB database (jobcopilot). Tests need a second, separate database
-- (jobcopilot_test) so `pytest` never touches dev data — see backend/tests/conftest.py and
-- TEST_DATABASE_URL in .env.example. The `vector` extension itself is still enabled by
-- `alembic upgrade head` against each database, not here, so dev/test/CI share one code path.
CREATE DATABASE jobcopilot_test;
