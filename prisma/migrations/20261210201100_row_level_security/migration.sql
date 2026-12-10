-- Row-level security: docs/ARCHITECTURE.md §7, docs/TASKS.md T-002.
-- The application sets `app.current_org` for the duration of a transaction
-- (src/lib/scope.ts). With no setting, the comparison is NULL and no PHI rows
-- are visible — a forgotten scope fails closed.

CREATE OR REPLACE FUNCTION app_current_org() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT current_setting('app.current_org', true)
$$;

ALTER TABLE "patient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "patient" FORCE ROW LEVEL SECURITY;
CREATE POLICY "patient_org_isolation" ON "patient"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

ALTER TABLE "consent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consent" FORCE ROW LEVEL SECURITY;
CREATE POLICY "consent_org_isolation" ON "consent"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

ALTER TABLE "ecg_study" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ecg_study" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ecg_study_org_isolation" ON "ecg_study"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

ALTER TABLE "review_decision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "review_decision" FORCE ROW LEVEL SECURITY;
CREATE POLICY "review_decision_org_isolation" ON "review_decision"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

-- Audit rows with a NULL orgId are system events and remain visible to the
-- platform administrator; everything else is tenant-scoped.
ALTER TABLE "audit_event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_event" FORCE ROW LEVEL SECURITY;
CREATE POLICY "audit_event_org_isolation" ON "audit_event"
  USING ("orgId" IS NULL OR "orgId" = app_current_org())
  WITH CHECK ("orgId" IS NULL OR "orgId" = app_current_org());
