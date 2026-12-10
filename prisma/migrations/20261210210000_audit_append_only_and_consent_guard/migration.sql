-- T-005: audit rows are append-only. The app role owns these tables, so a
-- trigger is the only guard that also binds the owner; corrections become new
-- rows. TRUNCATE needs its own statement-level trigger.
CREATE OR REPLACE FUNCTION audit_event_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_event is append-only'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER audit_event_no_change
  BEFORE UPDATE OR DELETE ON "audit_event"
  FOR EACH ROW EXECUTE FUNCTION audit_event_append_only();

CREATE TRIGGER audit_event_no_truncate
  BEFORE TRUNCATE ON "audit_event"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_event_append_only();

-- docs/COMPLIANCE.md §4: no processing starts before consent exists. The FK
-- only proves a consent row exists; this also requires it to be the same org,
-- the same patient (when the consent names one), and not withdrawn.
CREATE OR REPLACE FUNCTION ecg_study_consent_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1
    FROM "consent" c
   WHERE c."id" = NEW."consentId"
     AND c."orgId" = NEW."orgId"
     AND (c."patientId" IS NULL OR c."patientId" = NEW."patientId")
     AND c."purpose" = 'ANALYSIS'
     AND c."withdrawnAt" IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'study requires an active analysis consent for this patient'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ecg_study_requires_consent
  BEFORE INSERT ON "ecg_study"
  FOR EACH ROW EXECUTE FUNCTION ecg_study_consent_guard();
