## 2026-12-12 - Deletion requests with a grace period, and data export

**What changed**

- `deletion_request` (RLS-scoped, one pending request per patient) records who asked and an `executeAfter` of 30 days. No free-text reason is stored, because the request row survives the purge. Requesting removes nothing; a pending request can be cancelled. Both actions are audited.
- An hourly worker job sweeps organisations and purges each due request: stored objects first, then studies (cascading files, runs, reports, reviews, and assignments), then consents, then the patient row, all inside one org-scoped transaction. The receipt (studies, files, runs, reports, reviews, consents, objects) is stored on the request and in the audit log. If an object cannot be removed, no row is touched and the next run retries.
- `GET /api/patients/[id]/export` returns one JSON document (`spandan-export/1`) with the patient, consents, studies, files (mime, bytes, SHA-256, no storage keys), analysis payloads, reports, review decisions, and deletion history. `GET /api/patients/[id]/export/reports` renders every report with the same verified-aware payload the screen uses, then merges them into one PDF with `pdf-lib`.
- A shared `DataRights` card on the clinic patient page and the consumer page offers both downloads and the deletion request/cancel flow. New policy actions `patient:export` and `patient:delete` are granted to CONSUMER, CLINIC_DOCTOR, LAB_ADMIN, and ADMIN, not to CARDIOLOGIST or LAB_OPERATOR.

**Why**

- T-022 / ADR-034. The data principal has a right to a copy and to erasure; a grace period makes erasure reversible and the receipt makes it provable.

**Still risky**

- The purge job scans every organisation each hour; an index of tenants with pending deletions is the upgrade when tenant count grows.
- A 50-report export holds all rendered PDFs in memory before merging; the report cap and streaming are follow-ups.
- Export downloads are audited but not rate-limited.
- Deletion is irreversible after the grace period, by design; the request row survives the patient so the receipt remains.

---

## 2026-12-12 — Lab API v1 with keys, idempotency, and webhooks

**What changed**

- Own API-key lifecycle: `spd_<prefix>_<secret>`, SHA-256 at rest, scopes `studies:write` / `studies:read`, immediate revocation, and an audited create/revoke flow at `/lab/developer` for lab admins.
- `POST /api/v1/studies` accepts one file with `patientRef`, `patientName`, optional age and sex, and the lab's `consentVersion`. It finds or creates the patient by external ref inside the key's organisation, records consent evidence naming the key and request, sanitises the file, stores it, creates the study, and queues quality.
- Every POST requires `Idempotency-Key`. A replay returns the original body with `Idempotent-Replayed: true` and creates nothing; a reused key with a different body is a 409.
- `GET /api/v1/studies/{id}` returns status, quality, and the latest report state, scoped to the key's organisation.
- Org-scoped webhook endpoints with an HMAC-SHA256 signature over `<timestamp>.<body>`, a five-minute tolerance in the sample verifier, and obvious SSRF targets refused. The worker sends `study.quality_checked` / `study.failed`.
- OpenAPI 3.1 published at `/api/v1/openapi`; rate limits are documented in the contract.

**Why**

- T-021 / ADR-033. A lab must be able to integrate from the published contract without a browser session, and a retried submit must never create a second study.

**Still risky**

- Rate limits are documented but not enforced.
- Webhooks are one attempt, no retry or delivery record yet.
- Patient external-ref has no unique index, so concurrent first submissions can duplicate a patient.
- Rate-limit and webhook-retry work, plus `study.analysed`, are the next follow-ups.

---

## 2026-12-12 — Review queue with claim, verify, override, reject

**What changed**

- `/review` lists unreviewed analysis runs urgent-first, with patient, triage, finding counts, coverage and confidence. The same page shows a registration-number prompt when the signed-in reviewer has none.
- Claiming a case creates the report row and an active assignment. A partial unique index on `review_assignment("reportId") WHERE status = 'CLAIMED'` is the lock; a racing second claim fails at the database. Only the claimant can decide or release.
- Verify and override set `report.status = VERIFIED` with the reviewer id, registration number and timestamp. Reject leaves the report AI-only, records the reason, and closes the case. A verified report cannot be re-decided; an admin can reopen it, which is audited.
- Override records triage and next-step before/after plus a required reason in `review_decision.changes`. The immutable AI run keeps the original values.
- `/review/[runId]` reuses the clinic report renderer. The reviewer block is composed only for display, and the composed payload is re-validated before it can render as verified.
- `payload.ts` now treats an `overridden` decision as reviewed (ADR-032 amends ADR-028's strict check).
- Seed adds a synthetic clinic case with a synthetic registration number for the seeded cardiologist.

**Why**

- T-020 / ADR-032. A verification is only meaningful if it names a real reviewer, cannot be claimed twice, and cannot silently rewrite the AI reading.

**Still risky**

- Override edits the triage level and next step, not individual measurements; measurement editing needs the report editor task.
- The queue scans the latest 200 runs and sorts in memory; a persisted severity column is the next step past that.
- Nothing creates report rows until the first claim; the future analysis worker may pre-create them without changing this flow.

---

## 2026-12-12 — Clinic patient list and study timeline

**What changed**

- `/clinic` replaces the placeholder with a register form, name/reference search, a 25-row page with last study and status, and pagination. The form validates with zod, scopes the insert to the caller's org, writes a `patient.create` audit row without PHI, and opens the new patient.
- `/clinic/patients/[id]` shows the patient's studies newest first with triage and finding severity chips (icon + word + colour), the input-quality verdict and retake reasons, and every review decision. Missing or cross-tenant ids render 404.
- `src/lib/patients.ts` holds `listPatients` and `patientTimeline`, both through `withOrg`. A 500-patient test asserts pagination, name/reference search, a sub-second page, and zero cross-tenant rows.
- New `analysis_run` table stores the validated report payload for the latest run; RLS scopes it by org and a trigger rejects updates (ADR-008). `studyStatusFor` is shared with the consumer history.

**Why**

- T-019 / ADR-031. A clinic needs one place to find a patient and see what happened to each recording, with severity never conveyed by colour alone.

**Still risky**

- `contains` search is an ILIKE scan; add pg_trgm before a clinic reaches a few thousand patients.
- Timeline is capped at the latest 50 studies with no paging.
- Nothing writes `analysis_run` yet — the analysis worker lands with T-020; the timeline shows "No analysis result yet" until then.

---

## 2026-12-12 — Report PDF and public QR provenance

**What changed**

- `src/lib/report/print.tsx` builds a standalone A4 document from the existing renderers, with the verification QR, the link, and the review status. Letter-spacing is dropped in print so PDF text extraction does not split words into single characters.
- `src/lib/report/pdf.ts` prints it with Playwright Chromium (`playwright@1.64.0`), returns `too_large` above 2 MB, and closes the browser. `src/lib/report/artifact.ts` composes the signed token, `/v/<token>` URL, SVG QR (`uqr@0.1.3`), and PDF in one call.
- `src/lib/report/provenance.ts` signs a strict, non-clinical record (report id, issue time, status, reviewer for verified reports, SHA-256 payload fingerprint) with HMAC-SHA256; the token is stateless and rejects tampering, extra fields, and unknown secrets. Secrets under 32 characters are refused.
- `src/app/v/[token]/page.tsx` shows review status, reviewer, issue time, and the fingerprint only. Unknown or invalid tokens return 404. No patient, findings, or measurements.
- `src/lib/report/hash.ts` excludes the QR token from the fingerprint, so reissuing a link does not change the clinical hash.

**Why**

- T-017 / ADR-030: a printed report must be verifiable without exposing clinical content. The page is a capability check, not a report viewer.

**Still risky**

- A browser launches per report; move to a pooled browser in the worker before bulk printing.
- The QR page is public by design. Its token length is bounded, but rate limiting and revocation (a token denylist) are not built yet.
- Playwright needs its browser binary on every deployment host; the Docker image does not include it yet.

---

## 2026-12-12 — PDF metadata sanitiser

**What changed**

- `src/lib/ingest/sanitise.ts`: uploaded PDFs are rewritten before storage. Document info, XMP, page thumbnails, name trees (embedded files and JavaScript), and associated files are removed with their indirect objects, so the old bytes do not survive in the output.
- Encrypted PDFs are rejected; malformed or empty PDFs return `invalid_pdf`. `prepareUpload` throws `UploadError` with that code, and the upload route answers 422 with a sentence that names the fix.
- The text layer and page geometry are preserved; a test proves the sanitised fixture still parses with `parsePdfReport`.
- `pdf-lib` moved from dev to runtime dependencies. No new package.

**Why**

- T-030 / ADR-029. An uploaded report can carry author, institution, device, or attachment data that the patient never agreed to share. The sanitiser closes that leak before the object reaches storage.

**Still risky**

- File-attachment annotations on individual pages are not walked; only the catalog name tree and `AF` entries are removed. Add annotation cleanup before bulk lab intake.
- The sanitiser re-serialises every PDF, so storage bytes differ from the source and deduplication by source hash is not possible.
- Encryption is detected from the trailer and rejected; password-protected PDFs get a clear error, but there is no password-entry flow.

## 2026-12-12 — Wording policy coverage

**What changed**

- Forbidden list extended to verdict and claim forms: `diagnosis`/`diagnosed` (except the required "not a …" disclaimers), `detect`/`detected`, `accurate`/`accuracy`, plus the existing normal-ECG, healthy-heart, validation, and percentage-accuracy patterns.
- `src/lib/wording-scan.ts`: `scanMessageFiles` walks nested catalogs and reports the source file and dotted key for each violation.
- Tests now scan the rendered consumer report, pin all six canonical compliance strings, and scan any `src/messages/*.json` files that ship. A catalog fixture proves a bad key is reported as `src/messages/en.json` → `consumer.result`.
- Fixed two disclaimer mismatches found by the new pin: the clinic sentence was missing its second half, and the emergency text differed by one apostrophe.

**Why**

- T-018 / ADR-013. Copy review should fail CI with a location, not rely on a reviewer spotting a verdict word.

**Still risky**

- No locale files exist yet (T-023), so the locale-file scan passes vacuously until translations land.
- The scan is a phrase list, not a language model; a novel claim form can slip through and still needs human review.

## 2026-12-12 — Report data contract and renderers

**What changed**

- `src/lib/report/payload.ts`: zod-validated `ReportPayload` from `REPORT_SPEC.md §1` plus `isVerified`. Verified status requires reviewer name, registration number, timestamp, and a `verified` decision; `cannot_assess` requires `confidence: null`; non-finite measurements are rejected.
- `src/components/report/renderers.tsx`: `ConsumerReport`, `ClinicReport`, and `LabReport` over one contract. Triage carries icon, text label, and sentence (never colour alone); cannot-assess renders `unknown` with no findings list; a red flag still wins; the reviewer block renders only when verified.
- One disclaimer set per report from `src/lib/disclaimers.ts`; the clinic copy now matches the full compliance sentence, and emergency copy reuses the same constant.
- A4 print stylesheet in `src/app/globals.css`; page number, report ID, and language name in every footer.
- Tests render with `react-dom/server` (no Testing Library dependency): verification rules, forged verification, cannot-assess, null measurement as `—`, footer, grayscale-safe triage, disclaimer count, print CSS, and consumer snapshots for all six launch locales.

**Why**

- T-016 / ADR-028. The report is the product's trust surface; the contract now makes an unreviewed report impossible to render as reviewed.

**Still risky**

- PDF searchability, the 2 MB limit, and QR provenance are T-017, so criteria 7-8 of `REPORT_SPEC.md §8` are not yet exercised end to end.
- Self-hosted Indic font subsets are not in the repo; the theme falls back to system Noto (T-023).
- Layout snapshots are English copy for six locales; translated strings do not exist yet, so they lock structure rather than translation.
- Lab branding, accession number, barcode, and signature line are not in the payload; the lab renderer shares the clinic body until T-021.

## 2026-12-12 — Critical finding flow

**What changed**

- `src/components/emergency/emergency-gate.tsx`: full-screen `<dialog>` opened with `showModal()`, so focus is trapped and the page behind is blocked. Escape is cancelled and there is no close control; the only exit is the acknowledge button.
- `src/lib/emergency-actions.ts`: server action that requires a signed-in user and records the acknowledgement.
- `src/lib/emergency.ts`: `recordEmergencyAcknowledgement` verifies the study belongs to the caller's org and writes an append-only `emergency.acknowledged` row; `isEmergencyAcknowledged` reads the state back.
- `src/lib/emergency-copy.ts`: English message verbatim from `COMPLIANCE.md §3`; hi/bn/ta/te/mr copy marked draft until translator and clinician sign-off.
- Tests: copy completeness and exact English match, fallback locale, audit row written, cross-org study refused.

**Why**

- T-015 / ADR-027. A red finding can no longer be dismissed silently, and every dismissal is traceable.

**Still risky**

- The gate is not rendered by any page yet; T-016 owns the report surface and must check `isEmergencyAcknowledged` before rendering it.
- There is no DOM test of the dialog because Testing Library is not installed; behaviour is covered at the library and database level.
- Translations are drafts and need native review before a consumer launch (COMPLIANCE C4).

## 2026-12-12 — Triage rules engine

**What changed**

- `src/lib/triage/rules.ts`: one ordered, versioned rule table and one threshold object. Red: STEMI pattern (two contiguous leads above the limb/precordial gate), VT (finding or wide-complex tachycardia), severe bradycardia < 40 bpm, rapid AF at ≥ 150 bpm, high-grade AV block finding.
- Amber: tachycardia > 100, bradycardia 40–50, wide QRS, prolonged PR, prolonged QTc, QRS axis deviation, contiguous ST depression.
- `src/lib/triage/engine.ts`: `evaluateTriage` applies red, then unknown (cannot-assess, quality < 40, no coverage), then amber, then green; every result carries `ruleVersion`.
- 23 tests, including positive and negative fixtures for every red rule, unknown-never-green, and a SHA-256 snapshot of the threshold table pinned to the rule version.

**Why**

- T-014 / ADR-026. Triage decisions are now a reviewable table, not branches scattered through the UI.

**Still risky**

- Thresholds are placeholders copied from `REPORT_SPEC.md`; cardiologist sign-off is still required.
- VT, rapid AF, and high-grade AV block depend on findings or rhythm that the current stub never emits, so those rules are proven only by fixtures.
- The engine is not wired into the report or emergency screen yet; T-015 owns that flow.

## 2026-12-12 — Python ECG analysis service

**What changed**

- `services/ecg/` is a FastAPI service with `POST /analyse` (canonical signal in; measurements, axes, per-lead ST, findings, confidence, coverage out) and `GET /health`.
- Deterministic measurement engine (`app/measure.py`): band-passed R-peak detection for HR/RR, a median beat for PR/QRS/QT, Bazett and Fridericia corrections, frontal axes from leads I and aVF, and ST at J+60 ms. Values outside physiological guards are omitted; flatline, short records, and fewer than three beats return `cannot_assess` with a reason code.
- `app/model.py`: `ModelAdapter` protocol plus a `stub` that returns no findings and zero confidence.
- Pinned Python deps: FastAPI 0.168.0, uvicorn 0.56.0, numpy 2.5.5, scipy 1.18.1, pydantic 2.14.4, pytest 9.2.0, httpx 0.29.0, ruff 0.17.7.
- 29 pytest cases: 20 synthetic rate fixtures within ±5 bpm, interval ranges, per-lead ST coverage, flatline `cannot_assess`, stub never finding, payload validation, and a p95-style single-record timing check.

**Why**

- T-013 / ADR-025. Launches the analysis boundary before any model exists, so the product can say "AI-assisted analysis" without inventing a finding.

**Still risky**

- The engine is not clinically validated; ST and delineation accuracy are unmeasured. PTB-XL is not vendored, so the 20 fixtures are synthetic rather than the real record set the task names.
- The service is not wired into the worker yet (T-015/T-016), and there is no Docker image or compose entry.
- A model adapter exists but no model does; `stub` is the only implementation.

## 2026-12-12 — Canonical signal format and parsers

**What changed**

- `src/lib/ingest/signal.ts`: zod schema for the canonical signal — lead names, sampling rate, fixed `mV` units, per-lead samples, duration, per-lead gain/baseline, and provenance. `finalizeSignal` is the only gate before a signal leaves `lib`.
- `src/lib/ingest/wfdb.ts`: WFDB format-16 reader (PTB-XL shape) with gain/baseline applied; other formats, non-mV units, and a short data file fail with a specific code.
- `src/lib/ingest/csv.ts`: header-row CSV reader in mV; rejects a time column, duplicate or blank lead names, wrong column counts, non-numeric values, and a missing sampling rate.
- `src/lib/ingest/signal-file.ts`: `parseSignalFiles` routes a `.hea` + `.dat` pair or one `.csv`; XML/SCP/DICOM return `unsupported_format` naming the format.
- Tests: schema guards, WFDB round-trip of a 12-lead PTB-XL-shaped record (lead order + gains), CSV field-level errors, and dispatcher cases.

**Why**

- T-012 / ADR-011. Analysis can now be written against one shape regardless of input format.

**Still risky**

- Only WFDB format 16 and mV are decoded; formats 212/80 and uV/V need de-identified lab files before they can be added honestly.
- CSV carries no time column, so the sampling rate has to come from upload metadata; the UI that collects it is not built yet.
- The parsers are not wired into the worker; analysis submission is T-013.

## 2026-12-12 — PDF text-layer parser

**What changed**

- `src/lib/ingest/pdf.ts`: `parsePdfReport(bytes)` extracts the text layer with pdfjs-dist 6.5.438 and returns `{ measurements, impression, pageCount }` or one of `unsupported_layout` / `unreadable`.
- Measurement alias table recognises HR, PR, QRS, QT, QTcB, QTcF, and P/QRS/T axes in columnar, two-column, dotted-leader, title-case, and multi-page layouts. Values keep their printed unit and reference range; every entry has `source: 'machine'`.
- Gate: fewer than three distinct measurements is `unsupported_layout`, never a partial parse. A row without a numeric value is omitted. A plain `QTc` with no printed formula is dropped rather than assigned to Bazett.
- The impression block is read verbatim from `IMPRESSION`, `INTERPRETATION`, `MACHINE INTERPRETATION`, or `CONCLUSION` and stops at footer markers.
- Five synthetic fixtures built with pdf-lib 1.17.1 (dev only) in `src/test/fixtures/pdf-reports.ts`; they carry a "SYNTHETIC SAMPLE" banner and are not captures of real devices.
- Tests: 10 new cases covering all five layouts plus unknown layout, partial parse, corrupt bytes, non-numeric value, and no-formula QTc.

**Why**

- T-010. The worker can now read a machine-emitted PDF without sending anything to a third party.

**Still risky**

- The alias table is fitted to synthetic layouts. Real Indian printouts will need a de-identified capture set and probably column-order parsing before launch.
- Scans and encrypted PDFs are not read; a scan returns `unsupported_layout` and is the OCR path (T-011).
- PDF metadata is stored byte-for-byte; a sanitiser is tracked as T-030.
- The parser is not wired into the worker yet; T-011 owns the extraction pipeline.

## 2026-12-12 — Clinical UI system and page pass

**What changed**

- New design tokens: warm paper background, near-black ink, deep-pine brand, warm hairlines,
  and a single focus blue. Triage red/amber/green/grey are unchanged from `REPORT_SPEC.md`.
- Typography: Newsreader for display headings, Inter for UI text, loaded through `next/font`
  (self-hosted at build, no runtime request to Google). `text-wrap: balance` on headings.
- Shared component classes in `globals.css`: `.container-page`, `.btn`, `.card`, `.field`,
  `.badge`, `.eyebrow`, `.display`. No new UI dependency and no icon package — five inline icons.
- Redesigned home, sign-in, consumer report list, consent, upload, admin queue, role
  placeholders, error, and not-found pages. Added a brand mark and `icon.svg` favicon.
- Removed `capture="environment"` from the upload input so a phone can still choose a PDF;
  the OS picker offers the camera. Local validation errors no longer show a dead "Try again".
- Verified rendered pages with headless Chrome at 390 px and 1440 px: zero horizontal overflow,
  no console or runtime errors, loaded fonts, and one `h1` per page.

**Why**

- The app had functional but bare Tailwind defaults. This pass gives the product a calm,
  trust-first clinical language without decorating result surfaces or weakening any safety copy.

**Still risky**

- `next/font/google` downloads the two font families during `next build`. If CI builds offline,
  move the woff2 files to `public/fonts` and switch to `next/font/local`.
- Inter and Newsreader cover Latin only. Indic text falls back to system Noto fonts until the
  self-hosted Noto subsets in `REPORT_SPEC.md` §7 are added.
- No visual regression snapshot exists yet; later locale work must add them at 360 px and 1440 px.
- Screenshots were checked by DOM/layout measurements, not by a human eye, in this environment.

## 2026-12-12 — Queue, worker, and quality gate

**What changed**

- pg-boss 12.41.0 queue (`study-quality`), worker (`pnpm worker`), 3 retries with backoff,
  120 s expiry, and a dead-letter queue.
- Uploads enqueue a quality job after the study commits; a duplicate or replayed job is a no-op
  because the worker claims the study with `qualityCheckedAt = null`.
- Quality gate: Laplacian-variance blur, projection-profile skew, block-based glare, resolution,
  and blank-page detection. Reasons are codes (`blank_page`, `blurry`, `skewed`, `glaring`,
  `low_resolution`) stored on `ecg_study.quality`, with `qualityCheckedAt` and `failureCode`.
- PDFs are marked `deferred` (quality needs page rendering, T-010), not guessed.
- Consumer report labels now show quality-check outcomes and a retake prompt.
- Admin page shows live queue counts and dead-letter totals; seeded `admin@example.test`.
- Migration adds `QUALITY_CHECKED`, `quality`, `qualityCheckedAt`, and `failureCode`.

**Why**

- T-008 and the image half of T-009. The pipeline now persists a real first stage instead of
  leaving every upload in `UPLOADED`.

**Still risky**

- Enqueue is not transactional with the study insert; a crash in that window strands the study
  with no job (ADR-022).
- Killed-mid-job recovery relies on pg-boss expiry; a literal kill was not tested, only worker
  restart with a queued job.
- Quality thresholds and the glare heuristic are placeholders calibrated on synthetic images.
  The 20-image real fixture set does not exist yet.
- PDF quality is deferred until T-010; a PDF can reach `QUALITY_CHECKED` without any image check.
- The worker logs study UUIDs (not patient data), but no structured logging or request ids yet.

## 2026-12-11 — Upload, validation, and object storage

**What changed**

- `EcgFile` model with RLS, org-scoped storage key, MIME, bytes, SHA-256, and optional page count.
- `POST /api/studies`: consumer-only multipart upload with a 20 MB limit, magic-byte sniffing
  (rejects an executable renamed to `.pdf`), consent gate, image re-encode through sharp (drops
  EXIF/GPS), and an audit row.
- `GET /api/studies/:id/file`: org-scoped 5-minute signed read URL, audited as `study.read`.
- Consumer upload screen with camera capture, progress, readable errors, and retry. Consumer home
  lists uploaded reports with neutral status labels.
- Dev object storage is SeaweedFS behind the S3 API; MinIO images are no longer publicly pullable.
- Tests: 31 total, including magic bytes, EXIF orientation removal, storage-key shape, PDF
  passthrough, and cross-org file access returning 404.

**Why**

- T-006 and T-007. The first real upload path also exercises the consent trigger, RLS, audit, and
  the API-side session guard.

**Still risky**

- Resumable uploads are not built; retry re-sends the whole file. The T-006 AC is only partly met.
- SSE is disabled locally because SeaweedFS cannot do SSE-S3; production must set `S3_SSE=AES256`.
- A DB failure after the object write leaves an orphan object until a sweeper exists.
- PDFs are stored byte-for-byte, so PDF metadata is not stripped (no EXIF, but a producer string
  can remain).
- Only consumers can upload; lab and clinic upload paths are not built.

## 2026-12-11 — Consumer workspaces on sign-up

**What changed**

- Self-serve OTP sign-up now provisions a private `CONSUMER` org, a consumer membership, and one
  patient row. Previously the user had no membership and `/consumer` bounced back to sign-in.
- Org type gains `CONSUMER`; the seed consumer moves out of the shared `INTERNAL` org.
- Test: provisioning is idempotent and creates exactly one patient row.

**Why**

- ADR-020. RLS isolates by org, so sharing one org across consumers would leak patient rows
  between them. A consumer with no membership could not reach any page at all.

**Still risky**

- Provisioning runs on user creation, so an invited staff member would currently get a consumer
  workspace instead of joining the inviting org. The invitation flow must bypass this hook.
- Consumers cannot set their name before the patient row is created; it defaults to “Patient”.

## 2026-12-11 — Consent gate and audit log

**What changed**

- Versioned consent copy (`src/lib/consent-text.ts`), analysis and research opt-ins kept separate.
  Consumer consent screen under `/consumer/consent` with grant and withdrawal; evidence records
  version, IP, and user agent.
- Database guard: inserting a study now requires an active `ANALYSIS` consent for the same org and
  patient. Withdrawal blocks new studies; existing rows stay readable.
- Audit writer plus append-only DB trigger (UPDATE, DELETE, and TRUNCATE all rejected). Login events
  are written from the Better Auth session hook; consent grant/withdraw events from the action.
- Audit rows no longer have foreign keys, so deleting an org or user cannot alter history.
- Tests: 23 total, including audit immutability, metadata contains no email/phone shapes, and the
  consent guard rejects withdrawn or mismatched consent.

**Why**

- T-004 and T-005. Both are safety invariants that must live in the database, not only in actions.

**Still risky**

- The typed `409 consent_missing` response arrives with the first study-creation endpoint.
- Only login and consent events are written so far; study/report/export/delete/role/API-key events
  land with those features.
- Study consent matching allows a consent with no `patientId` (consumer consent) to cover any
  patient in the same org. Tighten once consumer uploads bind a patient row.

## 2026-12-11 — Auth, sessions, and route guards

**What changed**

- Better Auth email OTP wired end to end: auth route handler, two-step sign-in screen, seeded
  synthetic users, 8-hour database sessions.
- Org and role resolution (`getAuthContext`) plus `requireRoute` guards for `/clinic`, `/lab`,
  `/review`, `/consumer`, `/admin`. Wrong role returns 404, not 403.
- OTP endpoints rate-limited (5 attempts per minute per client).
- Tests: route access per role × route, plus a live smoke test of send OTP → verify → guarded page.

**Why**

- T-003. Route access is separate from the action matrix because a consumer may read their own
  study without being allowed into the clinic workspace.

**Still risky**

- Invitations are not built; adding staff needs a manual DB insert or a seed until an email provider
  is chosen.
- No API routes exist yet, so the API-side policy helper is unexercised.
- OTP delivery is still the dev console. Production throws instead of silently failing.
- Multi-org users resolve to their oldest membership until an org switcher exists.

## 2026-12-11 — Phase 4 foundation

**What changed**

- Repository, strict TypeScript, ESLint/Prettier, Vitest, Tailwind v4 tokens, app shell, CI.
- Prisma schema with org scoping, review decisions, audit rows; initial migration.
- Row-level security on every PHI table, enforced through `app.current_org`; the app role is
  non-superuser so RLS is not bypassed.
- Synthetic seed: two organisations, one patient/consent/study each.
- Policy, consent, wording, and tenancy tests (18 tests).

**Why**

- T-000, T-001 (shell), and T-002. Tenancy and wording are the two failure modes that are expensive
  to retrofit, so they landed with the schema rather than after it.

**Still risky**

- Triage thresholds are not encoded yet; they are placeholders pending clinician sign-off.
- Auth screens and route guards (T-003) are not built. The shell is public and static.
- `withOrg` transactions are the only enforcement at runtime; any new query path that uses the base
  Prisma client will silently see zero rows. That is deliberate (fail closed) but needs review.
- No object storage or queue yet; no OCR or waveform analysis.
