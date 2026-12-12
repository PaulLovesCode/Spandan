# T-028 — Operations Runbook

Version 0.1 · Date: 2026-12-12  
Scope: Next.js web app, `pg-boss` worker, PostgreSQL, S3-compatible object storage (SeaweedFS in dev), Python `services/ecg` FastAPI service.

---

## 1. Health, Logging & Metrics

### 1.1 Health Endpoint
- `GET /api/health` (Next.js): checks DB connectivity (`SELECT 1`), object storage reachability, and `services/ecg` `/health`. Returns `200 OK` with `{ status: "ok", db: "up", storage: "up", ecg_service: "up" }` or `503 Service Unavailable`.
- `GET /health` (`services/ecg`): returns `{ status: "ok", model_loaded: true }`.

### 1.2 Structured Logs
- JSON-formatted logs to `stdout` with fields: `timestamp`, `level`, `service`, `request_id`, `job_id`, `org_id`, `event`, `duration_ms`.
- **No PHI in logs** (`AGENTS.md` §7.8, `COMPLIANCE.md` §7): redaction at the logging boundary strips patient names, phone numbers, DOBs, and raw ECG text.

### 1.3 Queue Depth & Failure-Rate Metrics (`pg-boss`)
- **Queue depth:** `SELECT count(*) FROM pgboss.job WHERE state IN ('created', 'retry');`
- **Failure rate (15m window):** `failed / (completed + failed)` over `completed_on > now() - interval '15 minutes'`.
- **Alert thresholds:**
  - Worker heartbeat missing or queue depth > 50 for > 5 minutes → **Page on-call (P1)**.
  - Failure rate > 5% over 15 minutes → **Alert on-call (P2)**.

---

## 2. On-Call Expectations

- **Primary On-Call:** Acknowledges P1 alerts within **15 minutes**; P2 within **1 hour**.
- **Escalation:** Unacknowledged P1 after 15 minutes escalates to Engineering Lead.
- **Clinical Safety / Adverse Event:** Any report of patient harm or critical-finding routing failure is escalated to Clinical Lead within **24 hours** (`COMPLIANCE.md` §8).

---

## 3. Backup & Restore Drill

### 3.1 Automated Backups
- **PostgreSQL:** Daily encrypted `pg_dump` (or WAL-G basebackup) retained for 30 days in India-region object storage.
- **Object Storage:** Versioning enabled; retention aligned with `COMPLIANCE.md` §5 (originals 90 days, reports 3 years).

### 3.2 Restore Drill Procedure (Scratch Environment)
1. Provision isolated scratch DB (`ecg_scratch`) and scratch bucket.
2. Restore latest encrypted DB dump:
   ```bash
   pg_restore --clean --if-exists --dbname="$SCRATCH_DATABASE_URL" latest.dump
   ```
3. Verify row counts on `ecg_study`, `consent`, and `audit_log` (append-only).
4. Verify `audit_log` hash/sequence integrity and confirm no unencrypted PHI leakage.
5. **Drill record:** Documented; execution against live/scratch infra pending environment provisioning.

---

## 4. Key Rotation

- **Auth / Session secrets & API keys:** Rotate every 90 days via secret manager; dual-key overlap window of 24 hours.
- **Object storage credentials:** Rotate every 90 days; update env vars and restart web + worker processes.
- **Database credentials:** Rotate every 180 days with zero-downtime role swap.

---

## 5. Simulated Worker Outage Alert Verification

- **Procedure:** Stop `pnpm worker` in staging/scratch, enqueue a synthetic study job, and verify that the monitoring check (`pgboss.job` age > 5 minutes in `created` state) triggers an alert within 5 minutes.
- **Status:** Procedure documented; live execution pending staging/monitoring deployment.

---

## 6. Incident Response Template

```markdown
# Incident Report: [INC-YYYY-NNN] <Short Title>

- **Severity:** P0 (Data breach / Clinical safety) | P1 (Outage) | P2 (Degraded)
- **Detected at:** YYYY-MM-DD HH:MM IST
- **Resolved at:** YYYY-MM-DD HH:MM IST
- **Commander:** <Name>

## 1. Impact
- Affected tenants/users:
- Clinical safety / PHI impact: (If PHI breach, trigger DPDP Act 2023 notification to Data Protection Board + principals without delay)

## 2. Timeline
- HH:MM — Detection
- HH:MM — Containment
- HH:MM — Mitigation / Fix

## 3. Root Cause

## 4. Action Items
- [ ] <Preventive action> — Owner — Due Date
```
