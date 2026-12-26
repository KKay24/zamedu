-- ============================================================================
-- ZAMEDU PostgreSQL Database Bootstrap Script
-- Creates the non-superuser runtime role (`zamedu_app`) subject to Row-Level
-- Security (RLS) policies, while migrations run as `zamedu_admin`.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zamedu_app') THEN
    CREATE ROLE zamedu_app LOGIN PASSWORD 'zamedu_dev_app_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  ELSE
    ALTER ROLE zamedu_app WITH LOGIN PASSWORD 'zamedu_dev_app_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE zamedu TO zamedu_app;
GRANT USAGE ON SCHEMA public TO zamedu_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO zamedu_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO zamedu_app;
