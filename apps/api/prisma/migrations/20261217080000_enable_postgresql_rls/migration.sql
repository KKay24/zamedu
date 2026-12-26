-- ============================================================================
-- ZAMEDU Migration: Enable PostgreSQL Row-Level Security (RLS)
-- Enforces fail-closed tenant isolation at the database engine layer for the
-- non-superuser runtime role (`zamedu_app`).
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zamedu_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zamedu_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zamedu_app;
  END IF;
END
$$;

-- 1. tenants
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenants" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenants_tenant_isolation ON "tenants"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR id::text = current_setting('app.current_tenant_id', true)
  );

-- 2. institutions
ALTER TABLE "institutions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "institutions" FORCE ROW LEVEL SECURITY;
CREATE POLICY institutions_tenant_isolation ON "institutions"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

-- 3. campuses
ALTER TABLE "campuses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "campuses" FORCE ROW LEVEL SECURITY;
CREATE POLICY campuses_tenant_isolation ON "campuses"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

-- 4. memberships
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY memberships_tenant_isolation ON "memberships"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

-- 5. membership_roles
ALTER TABLE "membership_roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership_roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_roles_tenant_isolation ON "membership_roles"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

-- 6. roles (tenants may read global system roles + own custom roles, but only mutate own custom roles)
ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY roles_select_isolation ON "roles"
  FOR SELECT
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id IS NULL
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

CREATE POLICY roles_write_isolation ON "roles"
  FOR INSERT
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

CREATE POLICY roles_update_isolation ON "roles"
  FOR UPDATE
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

CREATE POLICY roles_delete_isolation ON "roles"
  FOR DELETE
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

-- 7. audit_logs
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_logs_tenant_isolation ON "audit_logs"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );

-- 8. subscriptions
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscriptions" FORCE ROW LEVEL SECURITY;
CREATE POLICY subscriptions_tenant_isolation ON "subscriptions"
  FOR ALL
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );
