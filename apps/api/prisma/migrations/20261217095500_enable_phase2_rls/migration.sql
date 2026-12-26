-- ============================================================================
-- ZAMEDU Migration: Enable PostgreSQL Row-Level Security (RLS) on Phase 2 Tables
-- Enforces fail-closed tenant isolation across Academics, Students, Guardians,
-- Enrolments, and Admissions under `zamedu_app`.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zamedu_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zamedu_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zamedu_app;
  END IF;
END
$$;

DO $$
DECLARE
  tbl TEXT;
  phase2_tables TEXT[] := ARRAY[
    'academic_years',
    'terms',
    'education_levels',
    'grade_levels',
    'class_groups',
    'streams',
    'subjects',
    'students',
    'guardians',
    'student_guardians',
    'enrollments',
    'admission_applications'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase2_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (current_setting(''app.bypass_rls'', true) = ''on'' OR tenant_id::text = current_setting(''app.current_tenant_id'', true)) WITH CHECK (current_setting(''app.bypass_rls'', true) = ''on'' OR tenant_id::text = current_setting(''app.current_tenant_id'', true))',
      tbl || '_tenant_isolation',
      tbl
    );
  END LOOP;
END
$$;
