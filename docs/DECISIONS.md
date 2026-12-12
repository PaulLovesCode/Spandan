# Decision log

Append-only. One entry per decision that is expensive to reverse. Status: `proposed` → `accepted` → `superseded`.

---

## ADR-001 — Clinical decision support, not diagnosis

**Date:** 2026-12-10 · **Status:** proposed
**Context:** A diagnostic claim triggers CDSCO device obligations and creates a duty of accuracy we cannot meet without Indian validation data.
**Decision:** Every output is "AI-assisted analysis" with a mandatory clinician review step. No surface ever states a diagnosis.
**Consequences:** Reports need three states (`draft`, `ai_only`, `verified`). Wording becomes a tested artefact. Marketing is constrained. Regulatory surface is materially smaller.

---

## ADR-002 — Consumer path is OCR-first, waveform analysis later

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Digitizing a photographed waveform is error-prone in ways that can invent ST changes; reading the machine's printed interpretation is a much smaller failure surface.
**Decision:** MVP consumer flow reads the printed report text. Waveform digitization ships behind a feature flag in v2, only after validation.
**Consequences:** Faster launch, lower risk. We do not serve users whose report has no printed interpretation.

---

## ADR-003 — Next.js monolith + one Python service

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Three surfaces share one pipeline and one report renderer; ML needs Python.
**Decision:** One Next.js app (UI + REST API), one FastAPI service (signal analysis), one worker process (Node). No microservice split, no monorepo tooling.
**Consequences:** Two languages, one deployable boundary each. Shared types are duplicated deliberately rather than generated.

---

## ADR-004 — pg-boss over Redis/BullMQ

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Job volume is low (≤ 1,000/day at launch) and every job follows a DB write.
**Decision:** Queue in Postgres via pg-boss.
**Consequences:** Transactional enqueue, one less service to operate and secure (matters when the DB holds PHI). Throughput ceiling around a few thousand jobs/min is far above our needs.

---

## ADR-005 — Playwright for PDF rendering

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Reports must be pixel-consistent, multilingual, and text-searchable.
**Decision:** Render a server-side HTML route and print to PDF with Chromium via Playwright.
**Consequences:** One dependency already needed for e2e tests; full CSS control; fonts must be embedded for Indic scripts. Adds ~300 MB to the image.

---

## ADR-006 — Better Auth for sessions, orgs, and API keys

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Four auth concerns (session, role, tenant, API key) are individually easy to get wrong.
**Decision:** Use Better Auth with email OTP and its organisation/API-key features, self-hosted.
**Consequences:** No per-MAU cost and no PHI leaving the region. Email OTP needs a mail provider — paid service, needs approval. Fallback if the plugin set disappoints: Auth.js + hand-rolled keys.

---

## ADR-007 — Tenant isolation in the database, not only in code

**Date:** 2026-12-10 · **Status:** proposed
**Context:** One missed `where org_id = ?` is a cross-tenant health-data leak.
**Decision:** `org_id` on every PHI row plus PostgreSQL RLS policies; app role cannot bypass.
**Consequences:** Every query runs under a scoped role; migrations and background jobs must set the tenant context explicitly. Slightly slower, much safer.

---

## ADR-008 — Analysis outputs are immutable and versioned

**Date:** 2026-12-10 · **Status:** proposed
**Context:** The reviewer must be able to see exactly what the AI said when they made a decision.
**Decision:** `analysis_run` + `analysis_finding` rows are insert-only and reference a `model_version`. Re-analysis creates a new run.
**Consequences:** Storage grows; no destructive updates; audit and model evaluation become possible.

---

## ADR-009 — Health data stays in India

**Date:** 2026-12-10 · **Status:** proposed
**Context:** DPDP allows transfer by default but the Government may restrict it; trust is also a selling point.
**Decision:** Single region in India. No PHI in third-party analytics, error trackers, or cloud LLM calls by default.
**Consequences:** Some tooling (error tracking, LLM features) must be self-hosted or dropped. Vendor choice narrows.

---

## ADR-010 — Triage is table-driven and clinician-owned

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Thresholds will change as clinicians review real cases, and they must be auditable.
**Decision:** Rules live in a versioned data file with unit tests per rule; a clinician signs off on each version; the version ID is stored on every alert.
**Consequences:** No thresholds buried in `if` statements. A rule change is a reviewed diff, not a code refactor.

---

## ADR-011 — Canonical signal JSON at the service boundary

**Date:** 2026-12-10 · **Status:** accepted (2026-12-12)
**Context:** Inputs are WFDB, CSV, XML/SCP, DICOM, PDF, and images.
**Decision:** Everything is normalised to one JSON schema (leads, sampling rate, units, calibration, provenance) before analysis. Parsers are dumb; analysis is input-agnostic. The schema is zod-validated in `src/lib/ingest/signal.ts`; WFDB format 16 and mV-only CSV are decoded, everything else returns `unsupported_format` with the format named.
**Consequences:** One place to add a format; one place to test. Lossy conversions must be recorded in `provenance`.

---

## ADR-012 — No model accuracy claims until Indian validation exists

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Public datasets are German, US, and Chinese. Published performance does not transfer.
**Decision:** No number appears in product copy, pitch decks, or the site. The model card states the datasets used and the absence of Indian validation.
**Consequences:** Harder sales conversation, impossible to lose one to an inflated claim. Model evaluation still runs internally.

---

## ADR-013 — One wording policy module gates all copy

**Date:** 2026-12-10 · **Status:** proposed
**Context:** Diagnostic language creeps in through marketing, error messages, and translations.
**Decision:** A single module defines forbidden and required phrases; unit tests scan rendered consumer strings and translations.
**Consequences:** Copy changes can fail CI. That is the point.

---

## ADR-014 — graphify for code architecture, Mermaid for design diagrams

**Date:** 2026-12-10 · **Status:** accepted
**Context:** graphify builds a knowledge graph from files and needs a real codebase to be useful; before Phase 4 there are only documents.
**Decision:** Mermaid in `ARCHITECTURE.md` now; run graphify on the repository after Phase 3 and before each major review, committing `graphify-out/GRAPH_REPORT.md`.
**Consequences:** Architecture diagrams stay reviewable in a PR; the graph adds cross-file discovery later.

---

## ADR-015 — ponytail as the default engineering discipline

**Date:** 2026-12-10 · **Status:** accepted
**Context:** The brief is ambitious and the default failure mode is a large half-built platform.
**Decision:** ponytail level `full`: smallest change that fully solves the task, no speculative abstractions, every shortcut recorded as a `shortcut:` comment.
**Consequences:** Some "obvious" infrastructure (Redis, monorepo, design-system package) is deliberately absent until a real need appears. Reviewers may need to defend additions.

---

## ADR-016 — Pin exact versions on scaffold

**Date:** 2026-12-11 · **Status:** accepted
**Context:** The scaffold picked the current stable versions, and a few major versions were deliberately avoided.
**Decision:** Next 16.5.1, React 19.3.1, Prisma 6.19.3 (not 7/8-rc), Better Auth 1.7.30, Zod 4.6.7, Tailwind 4.3.5, Vitest 5.1.2, ESLint 10.16.0 with typescript-eslint 8.75.0, TypeScript 5.9.3, pnpm 12.9.1, Postgres 16, pdfjs-dist 6.5.438, pdf-lib 1.17.1 (dev only). Versions are pinned in `package.json` and `pnpm-lock.yaml`.
**Consequences:** Upgrades are explicit changes. ESLint 10 needs typescript-eslint ≥ 8.75; older releases crash at startup.

---

## ADR-017 — RLS via a non-superuser role and `app.current_org`

**Date:** 2026-12-11 · **Status:** accepted
**Context:** ADR-007 requires Postgres RLS on every PHI table. Postgres superusers bypass RLS even with `FORCE ROW LEVEL SECURITY`, so a superuser app role would make the tenancy test pass while leaking data.
**Decision:** The app connects as a non-superuser role that owns the tables (`FORCE RLS` applies); each request runs inside `withOrg()`, which sets `app.current_org` transaction-locally. With no setting the comparison is `NULL`, so queries return no rows. Docker and CI both create the role as `NOSUPERUSER`.
**Consequences:** Any query path that skips `withOrg` fails closed and returns nothing — the tenancy test asserts this. Migrations and seeds must also run under a scope when they touch PHI.

---

## ADR-018 — Native form primitives before shadcn/ui

**Date:** 2026-12-11 · **Status:** accepted
**Context:** T-001 named shadcn/ui as the baseline. The first interactive screen is a two-field sign-in form; shadcn would add dependencies and generated components without changing behaviour.
**Decision:** The sign-in form uses native `form`, `input`, `label`, and `button` elements styled with the existing tokens. shadcn/ui is added when a composite component (dialog, combobox, toast) is actually needed, not before.
**Consequences:** No generated `components/ui` yet; every interactive element must still meet the T-001 accessibility criteria. This is a deliberate deferral, not a rejection.

---

## ADR-019 — Database-enforced consent and audit immutability

**Date:** 2026-12-11 · **Status:** accepted
**Context:** App-level checks can be bypassed by a new code path, a migration, or a direct SQL session. Consent and audit history are the two records a regulator will ask for.
**Decision:** A trigger on `ecg_study` rejects inserts unless the consent is `ANALYSIS`, belongs to the same org and patient, and is not withdrawn. A trigger on `audit_event` rejects UPDATE, DELETE, and TRUNCATE; audit rows have no foreign keys, so deleting an org or user cannot cascade into history.
**Consequences:** Corrections to audit data become new rows. Retention and purge jobs need an elevated role that is not the app role. The consent trigger runs under the caller's RLS scope, so study inserts must go through `withOrg`.

---

## ADR-020 — One private org per consumer
**Date:** 2026-12-11 · **Status:** accepted
**Context:** RLS isolates by `org_id`. Seeded consumers shared an `INTERNAL` org, which would let one consumer read another's patient row. Every self-serve OTP sign-up also created a user with no membership, so `getAuthContext` sent them back to sign-in.
**Decision:** A self-serve user gets a new `CONSUMER` org, a `CONSUMER` membership, and one patient row in the Better Auth user-create hook. The org name is generic; the patient name comes from the profile.
**Consequences:** Consumers are tenants of one. Staff must join an existing org through the invitation flow, not self-provision; that flow must bypass this hook when it lands. Match studies to consumers within their own org.

---

## ADR-021 — SeaweedFS replaces MinIO for local object storage

**Date:** 2026-12-11 · **Status:** accepted
**Context:** T-007 specified MinIO for dev. The `minio/minio` Docker Hub repository is no longer publicly pullable and `quay.io/minio/minio` returns 401 unauthenticated here. Object storage still has to be S3-compatible so production can use a managed store.
**Decision:** Dev uses SeaweedFS (`chrislusf/seaweedfs`, digest pinned) as the S3 endpoint at `http://localhost:8333`. The app only speaks the S3 API, so no production code depends on SeaweedFS. Pinned additions: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` 3.1188.0, `sharp` 0.35.6.
**Consequences:** SeaweedFS does not implement SSE-S3, so local runs set `S3_SSE=off`. Production must keep `S3_SSE=AES256` and use a store that supports it. The unsigned-bucket dev setup is local-only; production buckets stay private.

---

## ADR-022 - pg-boss queue, enqueue-after-commit, and placeholder quality thresholds

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-008 needs durable jobs, retries, and a dead-letter queue. pg-boss 12.41.0 runs on the existing Postgres, so no new stateful service. pg-boss cannot join a Prisma transaction: `send()` has no transaction handle, and a custom DB adapter would couple the queue to Prisma internals.
**Decision:** A single `study-quality` queue with `retryLimit: 3`, backoff, a 120 s expiry, and a `study-quality-dead` dead-letter queue. Upload enqueues after the study commits, with `singletonKey: studyId`. The worker claims a study with `updateMany where qualityCheckedAt = null`, so a replay or duplicate job does no second run. Quality thresholds live in `src/lib/quality/config.ts` as placeholders; PDF quality is deferred until T-010 renders pages.
**Consequences:** A crash between commit and `send()` strands the study in `UPLOADED` with no job, so an outbox is needed if that is ever observed. The admin page shows dead-letter counts but no re-drive action yet. Thresholds are calibrated on synthetic images only and need a real capture set plus cardiologist sign-off before launch.

---

## ADR-023 - Clinical UI system: warm paper, pine, Newsreader + Inter

**Date:** 2026-12-12 - **Status:** accepted
**Context:** The shell used bare Tailwind defaults: system font, grey cards, and no shared button or field styling. The product is trust-first and regulated, so the interface must stay calm and legible, carry no decorative motion, and keep triage colours reserved for triage. The brief asked for a considered visual pass, not a new component framework.
**Decision:** Tokens live in `src/app/globals.css`. Warm paper replaces grey; deep pine is the only brand accent; triage red/amber/green/grey stay exactly as `REPORT_SPEC.md` §3 defines them. Newsreader (display) and Inter (UI) are loaded with `next/font`, and shared `.btn`, `.card`, `.field`, `.badge`, `.eyebrow` classes hold the repeated styling. Icons are five local SVGs rather than a new dependency. No shadows, gradients, or motion beyond 150 ms hover/focus colour changes; `prefers-reduced-motion` disables transitions.
**Consequences:** `next build` fetches the two Google font families once; an offline CI must switch to `next/font/local` with woff2 files. Latin-only fonts fall back to system Noto for Indic scripts until those subsets are self-hosted. Triage colour is never the only signal: every badge also carries a dot, label, and text. shadcn/ui remains deferred per ADR-018.

---

## ADR-024 - PDF text layer via pdfjs-dist, fixtures via pdf-lib

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-010 needs the text layer and the position of each string, not a rendered image. Every machine vendor lays its table out differently, so a parser per vendor would not scale. Fixtures must be synthetic, which means generating PDFs rather than committing captures.
**Decision:** `pdfjs-dist` 6.5.438 (Apache-2.0) extracts text items with coordinates. One alias table, not per-vendor parsers, recognises HR, PR, QRS, QT, Bazett/Fridericia QTc, and the three axes anywhere in a line. A layout is accepted only with at least three distinct codes; fewer is `unsupported_layout`, never a partial parse. A row without a numeric value is omitted. Plain `QTc` without a printed formula is dropped rather than assigned to Bazett. `pdf-lib` 1.17.1 (MIT, dev only) builds the five synthetic layouts in `src/test/fixtures/pdf-reports.ts`.
**Consequences:** The alias table is tuned to the generated fixtures; real Indian printouts will add synonyms and possibly column-order parsing, so a de-identified capture set is still needed before launch. PDFs without a text layer return `unsupported_layout` and wait for OCR (T-011). Page rendering, and therefore the deferred PDF quality gate, is still open. PDF metadata is not stripped yet (T-030).



---

## ADR-025 - Deterministic measurement engine, stub model first

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-013 needs numbers a clinician could sanity-check, without any trained model and without claiming accuracy. A model cannot be validated on synthetic data, and there is no de-identified Indian dataset yet.
**Decision:** The FastAPI service has one endpoint, `POST /analyse`, taking the canonical signal JSON and returning measurements, axes, per-lead ST, findings, confidence, and coverage. Measurements are deterministic (`numpy`/`scipy`): band-passed R-peak detection for HR/RR, a median beat for PR/QRS/QT, Bazett and Fridericia corrections, frontal axes from leads I and aVF, and ST at J+60 ms. Any interval outside a physiological guard is omitted, not clamped. A flatline, a short record, or fewer than three beats returns `cannot_assess` with a reason code. The model adapter is an interface; the shipped `stub` returns zero findings and zero confidence. Values are pinned in `services/ecg/pyproject.toml` and `uv.lock`.
**Consequences:** The pipeline is testable end to end before a model exists and the report can say "AI-assisted analysis" without a fabricated finding. The measurement engine is not a diagnostic algorithm: real-world validation, including ST and delineation accuracy, has not been done. PTB-XL fixtures are not vendored because tests must not use the network; the 20 rate fixtures are synthetic, and a de-identified PTB-XL subset is still required for a real accuracy check. The service has no database and stores nothing.

---

## ADR-026 - Versioned triage table with a pinned threshold hash

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-014 requires table-driven triage, a version on every alert, and a guard against silently changing a clinical threshold.
**Decision:** `src/lib/triage/rules.ts` holds one ordered rule table and one `TRIAGE_THRESHOLDS` object. `evaluateTriage` applies red rules first (sensitivity beats specificity), then `unknown` for cannot-assess, low quality, or no coverage, then amber, then green. Every result carries `RULE_VERSION`. The test compares a SHA-256 of the threshold table against a value pinned to the current version, so changing a threshold fails until a new version is added and `RULE_VERSION` is bumped. Each red rule has a positive and a negative fixture; ST rules require two contiguous leads.
**Consequences:** An alert can be traced to the table that produced it. The thresholds are placeholders copied from `REPORT_SPEC.md` and still need cardiologist sign-off; the rules that depend on rhythm or AV-block findings cannot fire until the analysis side produces those findings, so they are exercised only by fixtures for now.

---

## ADR-027 - Emergency gate acknowledges through the audit log

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-015 requires a blocking emergency screen whose dismissal is recorded and cannot be skipped silently. There is no report table or acknowledgement column yet.
**Decision:** A native `<dialog>` shown with `showModal()` blocks the page, traps focus, and cancels Escape; the only exit is the acknowledge button. The server action records an `emergency.acknowledged` row through the existing append-only audit writer, scoped to the study and org. Acknowledgement state is read back from that row rather than a mutable column. Copy lives in `src/lib/emergency-copy.ts`; the English sentence is verbatim from `COMPLIANCE.md §3`, and every other launch locale is marked draft until translator and clinician sign-off.
**Consequences:** No schema change and no way to clear the screen client-side. A report surface must call `isEmergencyAcknowledged` (T-016). The gate itself has no automated DOM test because Testing Library is not installed; the copy contract and audit behaviour are tested at the library and database level.

---

## ADR-028 - One zod report contract, renderers tested without Testing Library

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-016 needs three renderers and a contract that cannot represent an unreviewed report as verified. Testing Library is not installed, and adding a DOM stack for three pure components would be a dependency for no user-facing gain.
**Decision:** `src/lib/report/payload.ts` owns the zod schema, inferred types, and `isVerified`. The schema rejects a `verified` status unless the review has a name, registration number, timestamp, and `verified` decision, and rejects `cannot_assess` with a confidence value. Renderers are pure functions with no hooks, so tests call `react-dom/server.renderToStaticMarkup` in the existing node environment. Tests assert the ten renderer criteria that belong to this layer; PDF searchability/size and QR provenance belong to T-017, and per-locale snapshots lock the consumer layout until T-023 adds translations. The clinic disclaimer was corrected to the full compliance sentence, and the emergency text now comes from `DISCLAIMERS` so there is one source.
**Consequences:** No new test dependency. A forged payload cannot render a reviewer block even if TypeScript is bypassed. Snapshot tests must be reviewed when copy changes. The renderers have no client interactivity; the emergency gate remains a separate client component that a page mounts above them.

---

## ADR-029 - Sanitise PDFs at upload with pdf-lib

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-030 must remove metadata from uploaded PDFs before storage, and the sanitiser has to run in the upload route, not only in tests. `pdf-lib` was already pinned as a test fixture builder. Removing a reference is not enough: pdf-lib writes every indirect object left in its context, so a deleted reference would still leave the original bytes searchable.
**Decision:** `src/lib/ingest/sanitise.ts` loads the PDF with `ignoreEncryption: true` and `updateMetadata: false`, rejects any trailer `/Encrypt`, requires at least one page, and then removes the info dictionary, catalog `Metadata`, catalog `Names` (embedded files and JavaScript name trees), catalog/page `AF`, and page `Thumb`. Each removed indirect object is deleted from the pdf-lib context so its bytes do not survive. `prepareUpload` runs this for `application/pdf` and hashes the rewritten bytes. `UploadError` carries `encrypted_pdf` or `invalid_pdf` to the route, which answers 422 with a sentence. `pdf-lib` moves from dev to runtime dependencies; no version change.
**Consequences:** Stored PDFs have no author, title, creator, producer, subject, keywords, XMP, thumbnail, or attachment. An encrypted PDF is refused rather than stored uninspected. File-attachment annotations are not walked yet (`shortcut:` in the module); that is acceptable for consumer photo/PDF uploads and must be added before bulk lab intake. The sanitiser re-serialises the file, so byte-for-byte archival deduplication is not possible; the hash is of the sanitised content.

---

## ADR-030 - Print reports from an in-process document; sign a stateless QR token

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-017 must turn a validated report into a text-searchable PDF under 2 MB with a QR that opens a public provenance page. The task text says "HTML route → Playwright → PDF". A public HTML route that serves a report would expose PHI to anyone who can reach the URL, and it would need its own auth, caching, and headers before it is safe to exist.
**Decision:** `src/lib/report/print.tsx` composes a standalone HTML document from the existing pure renderers and passes it to Playwright with `page.setContent(html)`. No report HTML is served over HTTP. `reportPdf` prints at A4 with `preferCSSPageSize`, rejects output over 2 MB, and launches a fresh Chromium per report. The QR encodes `/v/<token>`, where the token is base64url(JSON) + HMAC-SHA256 over a strict record: report id, issue time, status, reviewer name and registration (verified only), and a SHA-256 fingerprint of the payload. The page needs no database and no payload: an invalid, tampered, or unknown token is a 404, and the token cannot carry patient data because the schema is strict. `REPORT_TOKEN_SECRET` under 32 characters is refused and a missing secret makes every page 404. `playwright@1.64.0` (browser 1248 already present) and zero-dependency `uqr@0.1.3` are pinned.
**Consequences:** A printed report is verifiable without disclosing clinical content, and there is no public PHI route to secure. The trade-off is that the PDF-producing server must have a Playwright browser binary (not yet in the Docker image) and pays a browser launch per report; move to a pooled browser in the worker before bulk printing. Tokens are stateless, so revocation needs a denylist later. Print letter-spacing is zero so extracted text is searchable; the screen style keeps its tracking.

---

## ADR-031 - Persist each analysis pass as an immutable `analysis_run`

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-019 needs a per-patient timeline with triage and finding severity chips, and T-020 needs to verify or override the reading a clinician sees. The Prisma schema had no place to store an analysis result, while ADR-008 already requires immutable runs and re-analysis as a new row. Persisting findings in separate columns would duplicate the report contract and drift from `ReportPayload`.
**Decision:** Add `analysis_run(orgId, studyId, modelVersion, output JSONB, createdAt)`. `output` stores a validated `ReportPayload`; readers run `reportPayloadSchema.safeParse` and show "no readable report" when it fails. The table is org-scoped with the same RLS policy as other PHI, and a BEFORE UPDATE trigger rejects edits. Deletion stays allowed so deleting a patient can cascade. The timeline reads only the newest run per study; review decisions stay in `review_decision`. Patient creation writes an audit row and implies no consent — the study insert still requires an active analysis consent.
**Consequences:** One append-only place holds the exact reading a reviewer will act on, and the timeline cannot show a silently edited run. Nothing writes `analysis_run` yet; the analysis worker and report row land with T-020. `output` is a JSON snapshot, so querying by finding code needs application code or a later projection table; not needed for the timeline. Search remains an ILIKE scan until pg_trgm is justified.

---

## ADR-032 - Persist review state beside an immutable run, with a database-enforced claim

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-020 needs a claimable queue, verify/override/reject, a reviewer block, and an irreversible verification. ADR-008 already makes an analysis run append-only, so a reviewer must never rewrite the run payload. ADR-028 required `review.decision === 'verified'` for a verified payload, which leaves `overridden` unreachable even though the payload contract allows it.
**Decision:** Add `report`, one row per analysis run, holding the effective `status` (`AI_ONLY` -> `VERIFIED`), effective `triageLevel`, and the reviewer id plus `verifiedAt`. Add `review_assignment` with a partial unique index on `("reportId") WHERE status = 'CLAIMED'`, so two reviewers cannot hold the same case even under a race. Add `review_decision.changes` for override before/after values; the run payload stays untouched. The first claim creates the report row from the run; the analysis worker may also create it later. Verification requires a stored `user.registrationNumber`, never a generated one. A verified report cannot be re-decided by a reviewer; an ADMIN reopen returns it to `AI_ONLY` and writes an audit row. For display, the server composes a payload with `meta.status = verified` and the reviewer block, then re-validates it; if that fails, the AI-only payload is shown instead. `isVerified` and the payload schema now accept `decision: 'overridden'` as reviewed, amending ADR-028's strict check.
**Consequences:** The authoritative AI reading and the authoritative review state are separate rows, so an override never erases what the model said, and a verified report can be traced to a named, registered reviewer. Overrides cover triage and next-step text only; measurement editing needs a dedicated editor. The queue reads runs, not reports, and scans a bounded window until severity is projected into an indexed column. The public QR provenance page still reports a payload hash; verified status on that page must be composed from the report row when the PDF gains reviewer state.

---

## ADR-033 - Lab API keys, idempotent submissions, and signed webhooks

**Date:** 2026-12-12 - **Status:** accepted (amends ADR-006's API-key plugin choice)
**Context:** T-021 needs machine access for a lab LIS without a browser session. ADR-006 named Better Auth's API-key plugin, but that plugin was never enabled and it does not carry our org, scope, and audit model. Lab submissions also need replay safety and a completion signal.
**Decision:** Own the key lifecycle in `api_key`. A key is `spd_<12 hex prefix>_<48 hex secret>`; the prefix is the unique lookup key, the full key is stored only as SHA-256 (high-entropy, so no password hash), scopes are `studies:write` and `studies:read`, and revocation sets `revokedAt`, which fails the next request. Keys are managed at `/lab/developer` by LAB_ADMIN or ADMIN and audited. `POST /api/v1/studies` requires `Idempotency-Key`; a row is claimed before storage, holds the request hash, and stores the finished response. A replay with the same hash returns the original body and creates nothing; a different body or an in-flight key returns 409. The lab supplies `patientRef`, `patientName`, and `consentVersion`; the patient is matched by external ref inside the key's org, and a fresh consent row records the attesting key and request id. Webhook endpoints are org-scoped, refuse credentials and non-http(s) schemes, require a public https host in production, but may target localhost in development for testing, sign `sha256=<hmac>` over `<timestamp>.<body>`, and a sample verifier rejects a tampered or stale delivery. The OpenAPI 3.1 document is composed in code and served at `/api/v1/openapi`.
**Consequences:** API-key management no longer depends on Better Auth. Rate limits are documented (60 submissions, 600 reads per minute) but not enforced; a token bucket is needed before public launch. Webhooks are delivered once per event from the worker, with no retry or dead-letter table yet. `study.analysed` arrives with the analysis pipeline. The external-ref match has no unique index, so two concurrent first submissions can create duplicate patient rows. The lab attests consent; the evidence names the key and request so a false attestation is traceable, not prevented.
## ADR-034 - Erasure via a 30-day request, and export as JSON plus one merged PDF

**Date:** 2026-12-12 - **Status:** accepted
**Context:** T-022 needs two data-principal rights: a copy of everything held, and erasure. Erasure must remove database rows and stored objects together, survive a retry without double-deleting, and leave proof of what was removed. Export must reuse the same verified-aware report payload the screen shows, without duplicating payload composition.
**Decision:** A deletion request is a row in `deletion_request`, RLS-scoped like the clinical tables, carrying `patientId`, who asked, `requestedAt`, `executeAfter` = requestedAt + 30 days, and a status of PENDING, CANCELLED, or COMPLETED. No free-text reason is stored: the request row survives the purge, so a typed reason could keep a name alive after erasure. A partial unique index on `("patientId") WHERE status = 'PENDING'` means one live request per patient; cancelled and completed rows are history. The request has no foreign key to the patient, so the row survives the purge and keeps the receipt. Requesting and cancelling write audit rows; nothing is removed until the grace period ends, and a mistake can be cancelled. An hourly pg-boss job scans organisations (RLS needs an org context), finds due PENDING requests per org, and for each one removes S3 objects first, then studies (cascading files, runs, reports, review decisions, and assignments), then consents, then the patient row in one `withOrg` transaction. If an object delete fails, no row is touched and the request stays PENDING for the next run. The completed request stores a JSON receipt (studies, files, runs, reports, reviews, consents, objects, purgedAt) and an audit row records the same counts. Export is two downloads rather than a ZIP: `GET /api/patients/[id]/export` returns one `spandan-export/1` JSON document with storage keys omitted and file SHA-256s kept; `GET /api/patients/[id]/export/reports` composes each report through `reviewCase` (so reviewer state is the display copy), renders them with one Chromium launch, and merges them with `pdf-lib`. Both routes require `patient:export` and scope every query by org; a cross-tenant id is a 404.
**Consequences:** Erasure is reversible for 30 days and provable afterwards, at the cost of an hourly full-org scan and a 30-day window in which the data still exists. The purge is row-at-a-time per request, not batched, which is fine at pilot volume. A 50-report export holds every rendered PDF in memory before merging; a report cap or streamed merge is the upgrade. The two-download format avoids a ZIP dependency but is less convenient than one archive; this is an assumption to revisit with users. Export is audited but not rate-limited. The request names a patient id after the patient is gone, which is intended: no name or clinical content is stored on the request.

---

