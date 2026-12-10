# Architecture

Version 0.1 · Phase 2 draft. No code exists yet; this is the target design.

---

## 1. System context

```mermaid
flowchart LR
  subgraph Users
    L[Lab operator / LIS]
    D[Clinic doctor]
    C[Consumer]
    R[Reviewing cardiologist]
    A[Admin]
  end

  subgraph Platform["ECG platform (single region, India)"]
    W[Web app<br/>Next.js]
    API[REST API v1<br/>API keys]
    Q[Job queue<br/>pg-boss]
    WK[Ingest worker]
    ECG[ECG analysis service<br/>Python / FastAPI]
    OCR[Document extraction<br/>OCR + LLM]
    PDF[Report renderer<br/>HTML to PDF]
    RV[Review queue]
  end

  PG[(PostgreSQL)]
  OBJ[(Object storage<br/>S3-compatible)]
  EXT[Optional: ABDM sandbox]

  L --> API
  D --> W
  C --> W
  R --> W
  A --> W
  W --> API
  API --> Q
  Q --> WK
  WK --> OCR
  WK --> ECG
  WK --> PG
  WK --> OBJ
  WK --> PDF
  PDF --> OBJ
  RV --> W
  API <--> PG
  API --> OBJ
  API -. FHIR export .-> EXT
```

Mermaid is the source of truth for now. `graphify` (installed) is a **code**-graph tool — it will be run against the repository once Phase 4 creates real files, and again before each major review, to produce `graphify-out/GRAPH_REPORT.md` and an HTML graph. Generating a knowledge graph of Markdown before any code exists would produce a picture of prose, not architecture.

---

## 2. Tech stack and why

| Layer | Choice | Why this, not the alternative |
|---|---|---|
| Web | Next.js (App Router) + React + TypeScript strict | Server components keep PHI off the client; one deployable for UI + API; the team and the installed skills are React-native. |
| Styling | Tailwind + shadcn/ui (Radix primitives) | Accessible by default (focus traps, ARIA), themeable with tokens, no bespoke component library to maintain. |
| DB | PostgreSQL | Relational integrity for consent/audit chains, `jsonb` for findings, row-level security for tenant isolation. |
| ORM | Prisma | Migrations + typed client; boring and well understood. |
| Auth | Better Auth (email OTP, sessions, orgs, API-key plugin) | Gives sessions, roles, org memberships, and API keys in one library. Rolling all four by hand is the classic place this kind of app leaks. Self-hosted, no per-MAU fee. |
| Jobs | pg-boss (Postgres-backed) | No Redis to operate, transactional enqueue with the DB write, retries + dead-letter. Redis+BullMQ is faster but is a second stateful service for no benefit at our volume. |
| Object storage | S3-compatible interface (SeaweedFS in dev) | Vendor-neutral. **Cloud vendor not chosen — needs approval before Phase 4 deploy work.** |
| OCR | Tesseract for printed text; PaddleOCR for Indic scripts later | Free, local, no PHI leaves the box. Cloud OCR is a paid-service decision. |
| Structured extraction | LLM with strict JSON schema + user confirmation | Handles layout variance across machines. Must never be the only reader of a number — see §6. |
| ECG analysis | Python + FastAPI, `wfdb`, `numpy`, `scipy`, `onnxruntime` | The entire ecosystem for ECG is Python. ONNX lets us swap models without redeploying logic. |
| PDF | Playwright (Chromium) print-to-PDF of a server-rendered HTML route | One dependency already needed for e2e tests; HTML/CSS gives us print-quality typography and QR without a PDF DSL. |
| i18n | next-intl, ICU messages | Typed message keys, plural/gender rules, locale routing. |
| Tests | Vitest + Testing Library (unit/component), Playwright (e2e), pytest (services) | Standard; Playwright is reused for PDF generation. |
| Lint/format | ESLint (flat config) + Prettier; Ruff for Python | |
| CI | GitHub Actions | **Requires a git repo + remote. Not initialised yet — ask before creating.** |

---

## 3. Data model

Tenant boundary is `organisation`. Every PHI row carries `org_id` and is protected by PostgreSQL row-level security in addition to application checks.

```
organisation(id, name, type[lab|clinic|internal], branding_json, created_at)
user(id, email, phone, name, locale, status, created_at)
membership(user_id, org_id, role[lab_admin|lab_operator|clinic_doctor|cardiologist|admin])

patient(id, org_id, full_name, dob_or_age, sex, phone, external_ref, created_by, created_at)
  -- consumers get a patient row scoped to their own account org

ecg_study(id, org_id, patient_id, source[api|web|bulk],
          input_type[wfdb|csv|xml_scp|dicom|pdf|image],
          captured_at, device_label, status[uploaded|processing|analysed|failed],
          quality_json, critical_flag, created_at)

ecg_file(id, study_id, org_id, storage_key, mime, bytes, sha256, page_count)
  -- sha256 dedupes re-uploads; no PII in storage keys

consent(id, subject_user_id, patient_id, purpose[analysis|research|abdm_share],
        scope_json, granted_at, withdrawn_at, evidence_json, version)
  -- version points at the exact consent text shown

analysis_run(id, study_id, model_version_id, status, started_at, finished_at,
             coverage[cannot_assess|partial|full], confidence, output_json)
analysis_finding(id, run_id, code, label, severity[info|amber|red],
                 confidence, evidence_json, lead_refs, created_at)

model_version(id, name, version, kind[stub|open_baseline|custom],
              training_data_json, card_md, status[dev|shadow|active|retired])

report(id, study_id, run_id, kind[consumer|clinic|lab],
       language, status[draft|ai_only|verified],
       reviewer_user_id, verified_at, storage_key, qr_token, created_at)

review_assignment(id, study_id, reviewer_id, priority, due_at, status)
review_decision(id, assignment_id, action[verify|override|reject], notes,
                changes_json, decided_at)

critical_alert(id, study_id, rule_code, fired_at, acknowledged_by, acknowledged_at)

api_key(id, org_id, name, prefix, hash, scopes, last_used_at, revoked_at)
webhook_endpoint(id, org_id, url, secret, events, active)
webhook_delivery(id, endpoint_id, event, payload_json, attempts, status, next_at)

audit_event(id, org_id, actor_user_id, actor_type, action, target_type, target_id,
            ip, user_agent, meta_json, created_at)   -- append-only
deletion_request(id, subject_user_id, scope, requested_at, completed_at, report_json)
```

Rules:
- `report.status = 'verified'` is only reachable through a `review_decision` with `action = 'verify'`.
- Deleting a patient cascades to studies, files, analyses, reports; objects are purged by a job and the purge is audited.
- `audit_event` has no update/delete grant for the app role.
- Findings are immutable per `analysis_run`; re-analysis creates a new run.

---

## 4. API design (v1)

Base: `https://<host>/api/v1`. Version is in the path; breaking changes need v2. All responses JSON:API-ish: `{ data, meta, errors[] }`.

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/studies` | API key, session | Create study + upload (multipart or presigned PUT) |
| GET | `/studies/{id}` | API key, session | Status, quality, coverage |
| GET | `/studies/{id}/report` | API key, session | Report JSON + signed PDF URL |
| GET | `/studies/{id}/report.pdf` | API key, session | PDF stream |
| GET | `/patients/{id}/studies` | session | Timeline |
| POST | `/patients` | session | Create patient |
| POST | `/consents` | session | Record consent |
| DELETE | `/me/data` | session | Deletion request |
| POST | `/webhooks/test` | API key | Validate endpoint |
| GET | `/models` | admin | Active model version + card |

Cross-cutting:
- `Idempotency-Key` header on every POST; replay returns the original response.
- Rate limits per key: `submit 60/min`, `read 600/min`; `429` with `Retry-After`.
- Errors: stable machine `code` (`quality_too_low`, `unsupported_format`, `consent_missing`) plus human message per locale.
- Webhooks: HMAC-SHA256 signature header, exponential backoff (1m, 5m, 30m, 2h, 12h), 24h dead-letter.
- Every request carries a `request_id` echoed in logs and audit rows.

---

## 5. Processing pipeline

```mermaid
sequenceDiagram
  participant U as Uploader
  participant A as API
  participant S as Object storage
  participant Q as Queue
  participant W as Worker
  participant P as Python ECG svc
  participant R as Report
  U->>A: POST /studies (file + idempotency key)
  A->>A: auth, consent check, size/type validation
  A->>S: store original (encrypted, uuid key)
  A->>A: insert study(status=uploaded) + enqueue
  A-->>U: 202 {study_id}
  Q->>W: job(study_id)
  W->>S: fetch original
  W->>W: detect input type, hash, dedupe
  alt pdf/image
    W->>W: quality gate (blur, skew, glare, resolution)
    W->>W: OCR text + layout -> printed interpretation
    W->>W: LLM extraction -> strict JSON (measurements, impression)
    W->>W: numeric cross-check OCR vs extracted
  else raw signal
    W->>P: canonical signal JSON
    P->>P: filter, R-peak, intervals, axis, ST measurement
    P->>P: model adapter (stub / ONNX baseline)
    P-->>W: findings + confidence + coverage
  end
  W->>W: triage rules -> severity
  W->>W: persist run + findings (immutable)
  W->>R: render draft report
  W->>A: mark analysed, emit webhook
```

Failure semantics: each stage transitions the study status; a failure stores `failure_code` and reason, never a partial report. Retries are per stage, max 3, then dead-letter with an admin-visible note.

---

## 6. Trust-critical mechanics

**Quality gate (consumer path).** Reject before analysis when: blur score below threshold, skew > 5°, glare covering a lead, resolution < 1200 px on the long edge, or the printed interpretation is not found. Output is `cannot_assess` with the specific reason and a "retake photo" guide — never a guess.

**Numbers are read twice.** OCR text is displayed verbatim and the structured extraction must agree with it; disagreement sets the field to `null` and flags it for confirmation. Silently "correcting" a number is the single most dangerous thing this product could do.

**Triage rules** live in one module, versioned, table-driven:

| Rule | Severity | Action |
|---|---|---|
| ST elevation ≥ threshold in contiguous leads, suggestive of STEMI | red | Emergency screen + "call 108 / go to nearest emergency department" |
| Suspected VT / wide-complex tachycardia | red | Emergency |
| HR < 40 or > 150 with symptoms or irregularity | red | Emergency |
| AF with rate > 120 | red | Emergency |
| Second/third-degree AV block | red | Emergency |
| QTc > 500 ms | amber | Urgent review today |
| New LBBB / pathological Q waves | amber | See doctor within 24–48 h |
| Any low-quality input | grey | Retake / see doctor |

Thresholds are placeholders pending clinician sign-off. Sensitivity beats specificity: a false red is acceptable, a false green is not.

**Wording policy.** A single module exports forbidden and required phrases. Tests assert that rendered consumer copy contains no diagnostic verbs and always contains the disclaimer. This is how the product is prevented from drifting into a diagnostic claim over time.

---

## 7. Security model

| Control | Implementation |
|---|---|
| Auth | Email OTP + session cookie (httpOnly, secure, sameSite=lax); TOTP for staff |
| Authorisation | Role on `membership`; per-resource checks in one policy module; Postgres RLS as second layer |
| Tenant isolation | `org_id` on every PHI row; queries scoped by session org; cross-org access returns 404, not 403 |
| Transport | TLS 1.3; HSTS; no mixed content |
| At rest | DB encryption; object storage SSE with per-bucket keys |
| Secrets | Environment/secret manager only; no secrets in repo; key rotation documented |
| Files | Type sniffing (magic bytes), 25 MB cap, page cap, EXIF stripped, no execution, antivirus scan hook |
| Signed URLs | 5-minute TTL, single use for report PDFs |
| Audit | Append-only `audit_event`; log read/write/export/delete; 180-day minimum retention |
| Deletion | Request → soft delete → 30-day grace → hard delete + object purge → audit receipt |
| Data residency | Single region in India; no third-party call that carries PHI without an explicit decision |
| PII | Never in logs, object keys, or telemetry; redact at the logger boundary |
| PHI in LLM prompts | Explicitly decided per feature; default is **off**. A prompt containing a printed diagnosis is PHI. |

---

## 8. Deployment

| Environment | Shape |
|---|---|
| Dev | `docker compose`: Postgres, SeaweedFS (S3), web, worker, ecg service. Seed script generates synthetic data. |
| Staging | Same images, synthetic data only. Used for pilot demos. |
| Production | Managed Postgres, object storage, app + worker + ecg service containers, single region in India, backups with 7-day PITR |

Not yet decided (needs approval): cloud provider, managed vs self-hosted Postgres, CDN, error tracking vendor (Sentry is paid), email/SMS provider for OTP, LLM provider for extraction/translation.

Scaling assumptions: 1,000 studies/day at launch, each ≤ 25 MB. Analysis is CPU-bound and short (< 5 s per 12-lead record); OCR dominates. Worker concurrency 2–4 is enough for the first year.

---

## 9. Rejected alternatives

| Option | Why rejected |
|---|---|
| Serverless functions for the pipeline | Cold starts + 25 MB uploads + long OCR runs; containers are simpler and cheaper at steady load |
| A single Python monolith for web + ML | Loses React ecosystem and accessible UI tooling; ML deployment cadence differs from UI |
| Microservices per segment | Three surfaces share one pipeline and one report renderer; splitting now multiplies ops for zero benefit |
| Storing PHI in the browser (IndexedDB) for offline clinic use | Deletion, consent, and audit become unenforceable |
| Sending every upload to a cloud LLM | PHI egress, cost at consumer scale, and DPDP exposure; default to local, opt in per feature |
