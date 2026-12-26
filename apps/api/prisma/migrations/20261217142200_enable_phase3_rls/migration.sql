-- ============================================================================
-- ZAMEDU Migration: Enable PostgreSQL Row-Level Security (RLS) on Phase 3 Tables
-- Enforces fail-closed tenant isolation across Curriculum, Programmes, Staff,
-- Timetables, Attendance, Grading, Assessments, and Report Cards.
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
  phase3_tables TEXT[] := ARRAY[
    'curricula',
    'curriculum_versions',
    'programs',
    'courses',
    'staff_profiles',
    'class_subjects',
    'timetable_slots',
    'attendance_sessions',
    'attendance_records',
    'grading_scales',
    'grade_bands',
    'assessments',
    'assessment_components',
    'assessment_results',
    'report_cards'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase3_tables LOOP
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
