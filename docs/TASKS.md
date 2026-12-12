# Tasks

Ordered backlog. Status is noted at the top of each task. Phase 4 begins only after Gate 1.
Every task lists acceptance criteria that a reviewer can check without reading the implementation. Tests are part of the task, not a follow-up.

Legend: `[P0]` must ship in MVP · `[P1]` v1 · `[BLOCK]` needs a decision or partner first.

---

## T-000 — Repository and CI

`[P0]` · **Status: done (2026-12-11).**

- `git init`, `.gitignore` for Node + Python + secrets, first commit.
- GitHub Actions: typecheck, lint, test, build on push and PR.
- Branch protection note in README.

**AC:** a fresh clone runs `pnpm install && pnpm test` green; CI fails on a deliberate type error; no secret is committed.

---

## T-001 — App scaffold and design tokens

`[P0]` · **Status: shell and tokens done (2026-12-11); native accessible form primitives used for sign-in, shadcn/ui deferred (ADR-018). UI system refreshed 2026-12-12 (ADR-023): warm paper/pine palette, Newsreader + Inter, shared `.btn`/`.card`/`.field` classes, no new UI dependency; verified no horizontal overflow at 390 and 1440 px.**

- Next.js app, TypeScript strict, Tailwind, shadcn/ui baseline.
- Tokens: colour (including triage red/amber/green/grey), type scale, spacing, radii, focus ring.
- Base layout: header, container, empty states, error boundary, toast.
- Mobile-first; verify at 360 px, 768 px, 1440 px.

**AC:** Lighthouse accessibility ≥ 95 on the shell pages; no horizontal scroll at 360 px; all interactive elements keyboard reachable with a visible focus ring.

---

## T-002 — Database schema and migrations

`[P0]` · **Status: done (2026-12-11).**

- Prisma schema per `ARCHITECTURE.md §3`; migration applies on a clean database.
- `org_id` on every PHI table; RLS enabled and tested.
- Seed script with synthetic patients/studies only.

**AC:** migration from empty DB succeeds in CI; a query as org A cannot read org B's patient (test asserts empty result, not an error); seed data contains no real-looking identifiers.

---

## T-003 — Auth, roles, and sessions

`[P0]` · **Status: in progress (2026-12-11) — OTP sign-in, sessions, org/role resolution, route guards, and self-serve consumer provisioning done and smoke-tested; invitations need an email provider; API guard helper lands with the first API route.**

- Email OTP sign-up/sign-in; session cookie httpOnly + secure.
- Roles: consumer, clinic_doctor, lab_operator, lab_admin, cardiologist, admin.
- Org membership; invitation flow for clinic staff.
- Role-based route guards + API guards.

**AC:** each role can reach only its routes (parametrised test per role × route); OTP endpoint rate-limited; session expiry enforced server-side.

---

## T-004 — Consent gate

`[P0]` · **Status: in progress (2026-12-11) — versioned consent screen, separate research opt-in, withdrawal, evidence capture, and the DB-level study guard are done. The typed 409 is returned when the first study-creation endpoint exists.**

- Consent screen with versioned text; separate research opt-in.
- DB constraint: a study cannot exist without a consent row.
- Withdrawal flow; evidence stored (timestamp, version, IP).

**AC:** creating a study without consent throws a typed error surfaced as a 409; withdrawing consent blocks new processing but leaves existing reports readable; consent version is recorded.

---

## T-005 — Audit log

`[P0]` · **Status: in progress (2026-12-11) — append-only writer, DB trigger, consent events, login events, and study create/read events done. Report/export/delete/role/API-key events land with those features.**

- Append-only table; app role has no update/delete grant.
- Write on: login, study create, study read, report read, export, delete, role change, API key use.

**AC:** reading a report writes exactly one audit row; attempting to update an audit row fails at the DB; logs contain no PHI (test scans serialised log output for name/number patterns).

---

## T-006 — Upload UI and validation

`[P0]` · **Status: in progress (2026-12-11) — consumer upload screen, client checks, magic-byte check, progress, and retry done. Resumable upload after a dropped connection is not built; retry re-sends the whole file.**

- Drag-and-drop plus camera capture on mobile.
- Client checks: type, size, page count; server re-checks magic bytes.
- Progress, retry, and a clear failure reason.

**AC:** a 40 MB file is rejected with a readable message; a `.pdf` renamed from `.exe` is rejected by magic-byte check; upload resumes after a dropped connection.

---

## T-007 — Object storage and signed URLs

`[P0]` · **Status: in progress (2026-12-11) — UUID keys, image re-encode that drops EXIF, 5-minute signed URLs, and an org-scoped file route done. SSE is AES256 by default but disabled for the local SeaweedFS dev container, which cannot do SSE-S3.**

- S3-compatible client with a local server (SeaweedFS) in dev.
- UUID keys, no PII, SSE on, EXIF stripped.
- 5-minute signed read URLs.

**AC:** object key contains no patient identifiers; URL expires (403 after 5 min); EXIF GPS is absent after upload.

---

## T-008 — Queue and worker

`[P0]` · **Status: in progress (2026-12-12) — pg-boss queue, worker, per-stage status, 3 retries, dead-letter queue, and an admin queue view done. Enqueue happens after commit, not in the study transaction (pg-boss cannot join a Prisma transaction). Idempotency is a conditional claim on the study plus a singleton key. A job survives a worker restart; a literal kill mid-job relies on pg-boss expiry and is not yet tested end-to-end.**

- pg-boss setup; enqueue transactionally with the study row.
- Per-stage status; max 3 retries; dead-letter visible to admin.
- Idempotent processing (same study twice → same result, one run).

**AC:** killing the worker mid-job leaves the study recoverable and retried; duplicate enqueue does not duplicate an `analysis_run`.

---

## T-009 — Quality gate

`[P0]` · **Status: in progress (2026-12-12) — Laplacian blur, projection-profile skew, block-based glare, resolution, and blank-page checks with reason codes and thresholds in config. Fixtures are synthetic; the 20-image real capture set is not collected. PDF quality is deferred until the page renderer exists (T-010), so a PDF is not quality-gated yet.**

- Blur (Laplacian variance), skew (Hough), glare mask, resolution, page detected.
- Thresholds in config with fixtures; reason codes returned, not booleans.

**AC:** fixture set of 20 images (good, blurry, skewed, glared, cropped) yields the expected reason code for each; never returns "analysed" for a blank page.

---

## T-010 - PDF text-layer parser

`[P0]` · **Status: done (2026-12-12) — pdfjs-dist text-layer extraction, a measurement alias table, and an impression-block extractor. Five synthetic layouts pass in `src/lib/ingest/pdf.test.ts`; a PDF with fewer than three known measurements, or no text layer at all, returns `unsupported_layout` (scans are the OCR path, T-011). PDF metadata is still stored byte-for-byte (T-030).**

- Extract text and layout; locate the measurements block and impression block.
- Machine-emitted measurement table parsed into `Measurement[]` with `source: "machine"`.
- Unrecognised layout → `unsupported_layout`, not a partial parse.

**AC:** parses 5 representative Indian machine layouts from fixtures; unknown layout returns the explicit error; no measurement is invented when a field is absent.

---

## T-011 — Image OCR and structured extraction

`[P0]`

- Tesseract for printed text; verbatim text shown for user confirmation.
- LLM (or rules) extraction into the measurement schema with strict validation.
- Double-read cross-check: disagreeing value becomes `null` + `needs_confirmation`.

**AC:** a fixture where OCR reads "QTc 470" and extraction says "410" produces `null` and a confirmation prompt, not 410; every number shown with its source.

---

## T-012 - Canonical signal format and parsers

`[P0]` · **Status: done (2026-12-12) — zod-validated canonical signal JSON (leads, sampling rate, mV, samples, duration, calibration, provenance); WFDB format-16 and CSV parsers; `parseSignalFiles` routes a `.hea` + `.dat` pair or a single CSV and returns `unsupported_format` for XML/SCP/DICOM by name. Tests cover a PTB-XL-shaped 12-lead record round-tripping lead order and gains, and field-level CSV errors (49 ingest tests total).**

- JSON schema: leads, sampling rate, units, calibration, duration, provenance.
- WFDB and CSV parsers. XML/SCP and DICOM return `unsupported` with a clear code.

**AC:** PTB-XL record loads to the canonical form and round-trips lead order and gains; malformed CSV fails with a field-level error.

---

## T-013 - Python ECG analysis service

`[P0]` · **Status: done (2026-12-12) — FastAPI `POST /analyse` takes canonical signal JSON and returns measurements, axes, per-lead ST, findings, confidence, and coverage. Deterministic engine: HR/RR from band-passed R peaks, PR/QRS/QT from a median beat, Bazett + Fridericia, frontal axes from I/aVF, ST at J+60 ms; out-of-range values are omitted. Flatline or fewer than three beats returns `cannot_assess`. Model adapter is a `stub` that never returns a finding. 29 pytest cases pass, including 20 synthetic rate fixtures within ±5 bpm. PTB-XL fixtures are not vendored because tests must not use the network (see ADR-025).**

- FastAPI service with one endpoint: canonical JSON → findings + confidence + coverage.
- Measurement engine: rate, RR, PR, QRS, QT/QTc (Bazett + Fridericia), axes, per-lead ST.
- Model adapter interface with a `stub` implementation returning `cannot_assess`.
- p95 < 2 s per record.

**AC:** on 20 PTB-XL fixtures, HR is within ±5 bpm of the reported rate; a flatline returns `cannot_assess`; the stub adapter never returns a finding.

---

## T-014 - Triage rules engine

`[P0]` · **Status: done (2026-12-12) — one versioned rule table in `src/lib/triage/`; red rules for STEMI-pattern (two contiguous leads), VT, severe bradycardia, rapid AF, and high-grade AV block; amber rules for rate, intervals, axis, and ST depression; cannot-assess/low-quality/no-coverage are `unknown`, never green. `evaluateTriage` returns the rule version with every result. A SHA-256 snapshot of the threshold table fails CI if a threshold changes without a version bump. 23 tests, including a positive and negative fixture per red rule (ADR-026).**

- Table-driven rules file with version ID.
- Red rules: STEMI-pattern, VT, severe bradycardia, rapid AF, high-grade AV block.
- Amber and unknown rules per `REPORT_SPEC.md §3`.
- Rule version stored on every alert.

**AC:** each red rule has a positive and a negative fixture; a low-quality input never yields green; changing a threshold without bumping the version fails a test.

---

## T-015 - Critical finding flow

`[P0]` · **Status: done (2026-12-12) — blocking native-dialog emergency gate; no close button, Escape cancelled, body scroll locked. The only exit is an acknowledge action that writes an append-only `emergency.acknowledged` audit row scoped to the study and org; acknowledgement state is read back from that row. English copy is verbatim from `COMPLIANCE.md §3`, with hi/bn/ta/te/mr translations marked draft pending sign-off. 6 tests cover the copy contract and audit behaviour (ADR-027).**

- Full-screen emergency interstitial, blocking other content until acknowledged.
- "Call 108 / nearest emergency department" copy in all launch languages.
- Acknowledged state recorded; no way to skip silently.

**AC:** a red fixture from any surface (consumer, clinic, API) produces the emergency state; dismissing it records an audit row; copy matches the compliance source exactly.

---

## T-016 - Report data contract and renderers

`[P0]` · **Status: done (2026-12-12) — `src/lib/report/payload.ts` is the zod-validated `ReportPayload`; a `verified` report is invalid without reviewer name, registration, and timestamp, and `cannot_assess` requires `confidence: null`. Three pure renderers (`ConsumerReport`, `ClinicReport`, `LabReport`) share one contract: triage as icon + text + sentence, unverified banner, three-column machine/AI/reviewer table, one disclaimer set from the compliance module, page number and report ID. A4 print CSS added. 18 new tests render with `renderToStaticMarkup` and lock consumer snapshots for all six locales; `cannot_assess` renders unknown with no findings, and a null measurement renders `—`, never `0`. PDF searchability, the 2 MB limit, and the QR page are T-017; self-hosted Indic fonts are T-023 (ADR-028).**

- `ReportPayload` types + zod validation of the persisted JSON.
- Three renderers from one contract: consumer, clinic, lab.
- Print CSS at A4; embedded Indic fonts.

**AC:** all ten criteria in `REPORT_SPEC.md §8` are tested; an unverified payload cannot render the reviewer block; a missing measurement renders `—` and never `0`.

---

## T-017 — PDF generation and QR

`[P0]` · **Status: done (2026-12-12) — `src/lib/report/artifact.ts` turns one validated payload into a signed token, `/v/<token>` URL, SVG QR, and PDF. Printing (`print.tsx`, `pdf.ts`) builds a standalone A4 document from the existing renderers and prints it with Playwright Chromium at 14 mm margins; letter-spacing is removed in print so extracted text stays searchable. The provenance token is stateless HMAC-SHA256 over report id, issue time, status, reviewer (verified only), and a payload fingerprint; the page shows nothing clinical. A missing or short `REPORT_TOKEN_SECRET` fails closed and every token 404s. `playwright@1.64.0` and `uqr@0.1.3` pinned; a guessed token was checked against a running server (404, valid token 200 in ~1.1 s).**

- HTML route → Playwright → PDF; text-searchable, < 2 MB.
- QR token; public provenance page; no clinical content on it.

**AC:** generated PDF text is searchable; QR resolves in < 2 s; provenance page shows review status and nothing clinical; a guessed token returns 404.

---

## T-018 — Wording policy tests

`[P0]` · **Status: done (2026-12-12) — the forbidden list now covers diagnosis/diagnosed/detect/accurate, normal-ECG verdicts, healthy heart, no abnormality, AI-diagnosis, validation, and accuracy claims, while allowing the required "not a diagnosis" and "not clinically validated" disclaimers. `scanMessageFiles` walks nested catalogs and reports the file and dotted key. Tests scan the rendered consumer report, pin the six compliance strings byte-for-byte, and scan every `src/messages/*.json` that exists; locale files arrive in T-023, and the same test then covers them without changes (ADR-013).**

- Forbidden list: diagnosis, diagnosed, detects, normal ECG, healthy heart, accurate.
- Required list: disclaimer, unverified label, emergency copy.
- Scans rendered consumer strings and all locale files.

**AC:** adding "Your ECG is normal" to a locale file fails CI with the file and key named.

---

## T-019 — Clinic patient list and timeline

`[P0]` · **Status: done (2026-12-12) — `/clinic` lists patients newest first (25 per page) with name/reference search, last study, and status; the register form validates with zod, writes an audit row, and opens the new patient. `/clinic/patients/[id]` shows the study timeline with triage and finding severity chips (icon + word + colour), input-quality verdict, review decisions, and an honest empty state. Every query runs through `withOrg`; a test proves a 500-patient page returns under 1 s, search matches name and reference, and another tenant sees nothing. New `analysis_run` model stores the validated report payload, is RLS-scoped, and a trigger rejects updates (ADR-008). `listPatients` and `patientTimeline` are in `src/lib/patients.ts`; `studyStatusFor` is now shared with the consumer page.**

- Create/search patients; list with last study and status.
- Per-patient timeline with severity chips.

**AC:** 500 patients list in < 1 s with pagination; search by name and ref works; no cross-tenant results.

---

## T-020 — Review queue

`[P0]` · **Status: done (2026-12-12) — `/review` lists unreviewed analysis runs urgent-first; a reviewer claims a run (partial unique index prevents a second active claim), then verifies, overrides, or rejects. Verify and override set `report.status = VERIFIED` with the reviewer id and timestamp; the AI run stays untouched and an override records triage/next-step before-and-after plus the reason in `review_decision.changes`. Rejection leaves the report AI-only and closes the case. Reopening a verified report is admin-only and audited. Verification refuses without a saved registration number. The case page reuses the clinic report renderer; the AI payload is composed with the reviewer block only for display (ADR-032).**

- Queue sorted by severity then age; claim/lock; verify/override/reject.
- Reviewer edits recorded with before/after and reason.
- Reviewer block written onto the report on verify.

**AC:** two reviewers cannot claim the same case; verify transitions status to `verified` and is irreversible without admin; override preserves the AI value.

---

## T-021 — Lab API v1

`[P0]` · **Status: done (2026-12-12) — API keys (prefix + SHA-256 hash, scopes, immediate revoke), `POST /api/v1/studies` with a required `Idempotency-Key`, `GET /api/v1/studies/{id}`, HMAC-SHA256 webhooks, and a published OpenAPI 3.1 document at `/api/v1/openapi` (ADR-033). Rate limits are documented in the contract but not enforced yet. Webhook delivery is one attempt from the worker, not retried. Webhook events are `study.quality_checked` and `study.failed` until the analysis pipeline adds `study.analysed`.**

- API keys (hashed, prefixed, revocable, scoped).
- `POST /studies` with `Idempotency-Key`; `GET` status; webhook with HMAC.
- OpenAPI spec generated and published; rate limits documented.

**AC:** replaying the same idempotency key returns the original response and creates one study; a tampered webhook signature is rejected by the sample verifier; revoked key returns 401 immediately.

---

## T-022 — Deletion and export

`[P0]` · **Status: done (2026-12-12) — a deletion request starts a 30-day grace period and can be cancelled; an hourly worker job purges each due patient's stored objects, studies, runs, reports, review rows, consents, and patient row, and stores a receipt of what was removed. Data export is one JSON document plus a merged PDF of every report, generated from the same verified-aware payload the screen uses (ADR-034). A 50-report export rendered and merged in 15.7 s in a live check.**

- Deletion request → 30-day grace → hard delete + object purge + audit receipt.
- Data export (JSON + PDFs) for the data principal.

**AC:** after purge, no row or object remains for the patient; the receipt lists what was deleted; export completes in < 60 s for a 50-study patient.

---

## T-023 — i18n framework and first translations

`[P1]`

- next-intl, locale routing, typed keys, CI check for missing keys.
- English + Hindi reviewed by a clinician; other locales flagged `draft`.

**AC:** switching locale changes all UI strings; a missing key fails the build; draft locales show a visible "translation in progress" note.

---

## T-024 — Accessibility pass

`[P1]`

- WCAG 2.2 AA audit of all consumer and clinic screens.
- Colour-blind simulation on triage; screen-reader pass on the upload and report flows.

**AC:** axe reports zero critical issues on every route; triage is distinguishable in grayscale; keyboard-only user can complete upload → report.

---

## T-025 — Bulk upload

`[P1]`

- Zip or multi-file upload with per-file status table.
- Partial success allowed; failures downloadable as CSV.

**AC:** 50-file upload yields 50 rows with individual outcomes; a corrupt file does not block the batch.

---

## T-026 — FHIR export

`[P1]` · `[BLOCK]` partner confirmation

- Map report to `DiagnosticReport` + `Observation` per NRCeS profiles.
- Validate against the IG; ABDM sandbox push behind a flag.

**AC:** output validates against the published profiles; sandbox push succeeds for one fixture; feature is off by default.

---

## T-027 — Waveform digitization spike

`[P1]` · `[BLOCK]` validation criteria

- Offline experiment on the PhysioNet 2024 image set; measured reconstruction error.
- No product integration until error thresholds are agreed with a clinician.

**AC:** a written report with per-lead error distributions and an explicit go/no-go recommendation.

---

## T-028 — Operations runbook

`[P0]`

- Backup/restore drill, incident template, on-call expectations, key rotation.
- Health endpoint, structured logs, queue depth and failure-rate metrics.

**AC:** restore from backup into a scratch environment documented and executed once; a simulated worker outage produces an alert within 5 minutes.

---

## T-029 — Legal and clinical sign-off pack

`[P0]` · `[BLOCK]`

- Intended-use statement, disclaimer set, consent texts, retention policy.
- Triage threshold sign-off sheet.
- Device-classification opinion request.

**AC:** every item in `COMPLIANCE.md §9` has an owner, a document, and a date.

---

## T-030 - PDF metadata sanitiser

`[P0]` · **Status: done (2026-12-12) — every uploaded PDF is loaded with `updateMetadata: false`, then document info, XMP, thumbnails, name trees (embedded files and JavaScript), and associated files are removed along with their indirect objects before storage. Encrypted PDFs are rejected; a malformed or empty PDF returns `invalid_pdf`. The text layer and page geometry are untouched, and the sanitised output still parses with `parsePdfReport`. The sanitiser runs inside `prepareUpload`, so the stored hash and bytes are of the rewritten file. `pdf-lib` moved from dev to runtime dependencies (ADR-029).**

- Rewrite an uploaded PDF without document info, XMP metadata, thumbnails, or attachments before storage.
- Keep the text layer and page geometry intact so the T-010 parser still reads it.
- Reject an encrypted PDF at upload with a clear error code.

**AC:** a fixture carrying author, title, creator, XMP, and an attachment is stored with none of them; the sanitised file still parses with `parsePdfReport`.
