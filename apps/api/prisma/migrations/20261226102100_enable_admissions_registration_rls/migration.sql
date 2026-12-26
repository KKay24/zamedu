-- ============================================================================
-- ZAMEDU Migration: Enable Forced PostgreSQL RLS on Admissions, Registration
-- & Academic Enrolment Workflow Tables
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
  workflow_tables TEXT[] := ARRAY[
    'admission_form_versions',
    'admission_requirements',
    'admission_reviews',
    'admission_offers',
    'registration_configurations',
    'registration_requirement_items',
    'student_registrations',
    'student_registration_documents',
    'student_registration_approvals',
    'student_number_sequences',
    'student_transfer_records',
    'course_offerings',
    'student_course_registrations',
    'lifecycle_status_history'
  ];
BEGIN
  FOREACH tbl IN ARRAY workflow_tables LOOP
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
