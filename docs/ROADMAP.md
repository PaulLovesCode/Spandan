# Roadmap

Version 0.1 · Phase 2 draft. Dates are relative ("week 1") because the start date is not fixed.

Milestone = shippable increment. Gate = a decision that must be made before the next milestone starts.

---

## Phase 0 — Environment and skills (done)

- Toolchain verified: Node 26.13, pnpm 12.9, Python 3.12, Docker 29.5, Git 2.56, uv.
- 29 skills installed across `.opencode/skills` and `.agents/skills` (design, React performance, docs, PDF/Office, testing, MCP, skill authoring).
- `ponytail` and `graphify` confirmed installed and working.
- Not installed / missing: `gh` CLI; no git repository yet; no cloud credentials.

**Exit:** user reviews the Phase 0 report. ✔

---

## Phase 1 — Research (done)

`docs/research.md` with product landscape, digitization approaches, dataset licenses (PTB-XL CC BY 4.0 verified; MIMIC-IV-ECG ODbL verified), CDSCO/ABDM/DPDP posture, and Indian report conventions.

**Exit:** research questions R1–R5 logged as open.

---

## Phase 2 — Planning documents (done)

PRD, Architecture, Compliance, Report spec, Roadmap, Tasks, Decisions, AGENTS.md, CLAUDE.md.

**Gate 1 — approval:** you approve scope, stack, and whether the first customer is a lab or a clinic.

---

## Phase 3 — Scaffold and foundations (weeks 1–2)

- Repository initialised, CI green on an empty app.
- Design tokens and the component baseline (`frontend-design`, `design-taste-frontend`, `web-design-guidelines` skills drive this).
- Postgres + Prisma schema from `ARCHITECTURE.md §3`, migration applies clean.
- Auth + roles + org membership + consent gate.
- Audit log writing on every read of a study.
- Synthetic seed data generator (no real PHI, ever).

**Milestone M1:** a doctor can log in, create a patient, record consent, and an audit row appears. No upload yet.

---

## Phase 4 — Upload and ingest (weeks 3–4)

- Upload UI (drag, camera on mobile), file validation, SHA-256 dedupe.
- Object storage, signed URLs, EXIF strip.
- Queue + worker with per-stage status and dead-letter.
- Quality gate with explicit `cannot_assess` reasons.
- Input parsers: PDF text-layer, image, WFDB, CSV. XML/SCP and DICOM stubs that fail loudly.

**Milestone M2:** uploading a real machine PDF produces a parsed measurement set, or a clear refusal.

---

## Phase 5 — Analysis and reports (weeks 5–7)

- Python ECG service: canonical signal JSON, measurement engine, ONNX adapter, stub model.
- Structured extraction from OCR with double-read cross-check.
- Triage rules v1 (clinician-reviewed thresholds), critical-alert flow, emergency screen.
- Report renderer (consumer, clinic, lab) + QR provenance page.
- Wording policy module with tests.

**Milestone M3:** end-to-end — upload → analysis → report → PDF, always labelled unverified, with a working emergency screen on fixtures.

---

## Phase 6 — Human review (week 8)

- Review queue, assignment, verify/override/reject, annotations, reviewer block on reports.
- Feedback capture against model version.
- Reviewer dashboard with turnaround metrics.

**Milestone M4:** a report can reach `verified` and only through a recorded clinician decision.

---

## Phase 7 — Lab API and pilot readiness (weeks 9–10)

- API v1 with keys, idempotency, rate limits, webhooks, versioned docs.
- Bulk upload (v1).
- Branding per lab, multi-user lab orgs.
- Operational runbook, backup/restore drill, incident template.
- Pilot onboarding pack for the first lab.

**Milestone M5:** a lab can integrate from the docs alone, with a webhook delivering a PDF.

---

## Phase 8 — Localisation and consumer (weeks 11–12)

- 6 languages with clinical review of critical strings.
- Consumer flow hardening: photo guide, retake loop, glossary, deletion.
- Accessibility audit (WCAG 2.2 AA) and mobile pass at 360 px.
- Load test at 10× expected launch volume.

**Milestone M6:** consumer flow usable in Hindi by a non-medical user, with a comprehension test.

---

## Post-MVP (unscheduled)

- Waveform digitization from photos (gated on validation).
- FHIR/ABDM export and sandbox integration.
- Comparison view and trends.
- Indian data collection programme with ethics approval; model retraining.
- CDSCO registration track if classification requires it.

---

## Gate summary

| Gate | Decision | Needed by |
|---|---|---|
| 1 | Scope approved; first customer segment | End of Phase 2 |
| 2 | Cloud vendor + region | Start of Phase 4 |
| 3 | LLM/OCR provider for extraction (or all-local) | Start of Phase 5 |
| 4 | Cardiologist under contract (name withheld publicly) | Start of Phase 6 |
| 5 | Pilot lab signed, formats confirmed | Start of Phase 7 |
| 6 | Legal opinion on device classification | Before any real patient data |
| 7 | Translation vendor + clinical reviewers | Start of Phase 8 |

---

## What I need from you to keep moving

1. Approve Phase 2.
2. Pick the first segment (lab vs clinic) — changes Phase 3–4 order.
3. Approve or defer the cloud vendor decision; until then everything runs locally in Docker.
4. Confirm whether a git repository should be created here (it is not one today).
