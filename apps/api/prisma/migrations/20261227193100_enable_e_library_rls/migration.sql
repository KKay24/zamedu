-- ============================================================================
-- ZAMEDU Migration: Enable Forced PostgreSQL RLS on E-Library Tables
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
  library_tables TEXT[] := ARRAY[
    'libraries',
    'library_authors',
    'library_publishers',
    'library_categories',
    'library_resources',
    'library_resource_files',
    'library_resource_categories',
    'library_resource_tags',
    'library_resource_audiences',
    'library_resource_licences',
    'library_copyright_complaints',
    'library_digital_loans',
    'library_reservations',
    'library_reading_progress',
    'library_bookmarks',
    'library_collections',
    'library_collection_resources',
    'library_reading_lists',
    'library_reading_list_resources',
    'library_reading_list_assignments',
    'library_resource_access_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY library_tables LOOP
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
