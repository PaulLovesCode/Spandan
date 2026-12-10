# PRD — AI-assisted ECG analysis platform (India)

Version 0.1 · Phase 2 draft · 2026-12-10
Owner: product. Status: **awaiting approval** at the Phase 3 gate.

---

## 1. Vision

A clinic in a tier-2 Indian town gets a 12-lead ECG printout and a worried patient in the same room. Today the doctor either trusts the machine's one-line impression or sends the patient to a district hospital three hours away.

We give that doctor a second, honest opinion in thirty seconds — what the ECG shows, how confident the system is, what it cannot tell, and whether this patient needs emergency care now — in language the patient can read, with a doctor's name on it before it counts.

**One-line positioning:** *AI-assisted ECG analysis with a human in the loop, built for Indian clinics, labs, and patients.*

Never: "AI diagnosis". Never: a claim of clinical accuracy we have not earned.

---

## 2. Personas

| Persona | Context | Job to be done | What success looks like |
|---|---|---|---|
| **Dr. Meera** — single-doctor clinic, Nashik | Windows laptop, phone hotspot, 60 patients/day, no EMR | "Show the patient what's wrong without me translating cardiology into Marathi for ten minutes" | Opens a report on screen, patient understands, referral decision made in <2 min |
| **Arjun** — lab operations lead, 4-centre diagnostic chain, Hyderabad | Bulk uploads from 3 ECG machines, existing LIS | "Stop manually re-typing ECG impressions; give referring doctors a branded PDF" | 200 ECGs/day via API, zero manual typing, branded reports auto-delivered |
| **Sunita** — 34, Kolkata, mother of two | Phone only, has a photo of her father's ECG report | "Is this serious? Should we go to hospital tonight?" | Plain-language answer in Bengali, a colour, and a clear next step in <60 s |
| **Dr. Rao** — consultant cardiologist, reviewing remotely | Paid per review, 40 reviews/week | "Show me the AI's reasoning, let me override it in two clicks, and put my name only on what I actually read" | Median review time <90 s, full audit trail |

---

## 3. User stories (MVP-scoped marked ★)

### Labs
- ★ As a lab operator I can upload a batch of ECG files (PDF, XML/SCP, CSV, WFDB) and see per-file status.
- ★ As a lab I get a REST API with an API key, idempotent submission, and a webhook on completion.
- ★ As a lab I can put my logo and address on the report, and my doctors' details.
- ★ As a lab admin I can see every report issued under my organisation and who reviewed it.
- As a lab I can pull results in FHIR `DiagnosticReport` form for ABDM.

### Clinics
- ★ As a doctor I can create a patient with just name, age, sex, and phone.
- ★ As a doctor I can upload or drag a PDF/photo and see the explanation on screen.
- ★ As a doctor I see the machine's original impression *next to* the AI's, clearly separated.
- ★ As a doctor I see a colour triage (red/amber/green) and the reason for it.
- ★ As a doctor I can see past ECGs for the same patient on a timeline and compare two.
- As a doctor I can print or WhatsApp the report to the patient.

### Consumers
- ★ As a user I can photograph my ECG report and get a plain-language explanation in my language.
- ★ As a user I get a clear "what to do next" line, and an emergency screen for red-flag findings.
- ★ As a user I am told, unmissably, that this is not a diagnosis and does not replace a doctor.
- ★ As a user I can delete my upload and my data on request.
- As a user I can upload a photo of the *waveform* and get an analysis (v2, gated).

### Cardiologist
- ★ As a reviewer I get a queue with severity-sorted items and the AI's findings.
- ★ As a reviewer I can verify, edit, or reject; my decision is recorded with timestamp, reason, and my registration number.
- ★ As a reviewer I can annotate a lead or a region and that annotation is preserved.
- As a reviewer I can flag a case as training data with consent confirmed.

### Admin
- ★ As an admin I can see audit logs, disable a user, revoke an API key, and change feature flags.
- As an admin I can see model version, coverage, and "cannot assess" rates per segment.

---

## 4. Feature priority

| Priority | Feature | Surface | Notes |
|---|---|---|---|
| **MVP** | Consumer: upload PDF/photo → OCR → explain → triage colour → multilingual | Consumer | No waveform analysis. Lower risk. |
| **MVP** | Clinic: patient, upload, explanation, history list | Clinic | Single user per clinic initially |
| **MVP** | Report PDF with QR, disclaimers, branding | All | Reuses the same renderer |
| **MVP** | Cardiologist review queue (verify / override / reject) | Internal | Manual assignment; no routing logic yet |
| **MVP** | Emergency screen for red-flag findings | All | Sensitivity over specificity |
| **MVP** | Consent capture, deletion request, audit log, RBAC | All | Non-negotiable |
| **MVP** | Lab API v1: submit, status, webhook, API key | Labs | One file per request; bulk = client loop |
| **v1** | Bulk upload (zip/folder), batch status UI | Labs | |
| **v1** | FHIR `DiagnosticReport` export, ABDM sandbox push | Labs | Requires partner + credentials |
| **v1** | Waveform viewer with lead grid and measurement overlay | Clinic | Read-only rendering |
| **v1** | ECG-to-ECG comparison with deltas | Clinic | |
| **v1** | Extra languages + clinic-level default language | All | |
| **v1** | API rate limiting, usage dashboard, versioned docs | Labs | |
| **Later** | Waveform digitization from photos | Consumer | Gate on validation, see research §2 |
| **Later** | Model training on consented Indian data | Internal | Requires ethics approval + IRB |
| **Later** | Wearables (single-lead) with explicit lower-confidence labelling | Consumer | |
| **Later** | ABDM HIE-CM as a HIP | Labs | Partnership-gated |

### Explicit non-goals
- Not an EMR, not a billing system, not a scheduling tool.
- No drug recommendations, doses, or treatment plans.
- No "normal ECG" certificate or fitness-for-work clearance.
- No paediatric-specific interpretation (under-18 uploads blocked in consumer flow, allowed only via a clinician account with acknowledgement).
- No continuous monitoring or wearable streaming.
- No app-store mobile app in MVP (responsive web only).

---

## 5. Success metrics

All targets are **internal engineering/operational targets**, not clinical claims.

| Metric | MVP target | How measured |
|---|---|---|
| Upload → explanation time (p50) | < 45 s | server timings |
| "Cannot assess" rate on consumer photos | < 25% at launch, falling | quality gate counters |
| Emergency-screen recall on synthetic red-flag fixtures | 100% of fixture set | automated test |
| Reports issued without reviewer name visible when unverified | 0 | assertion in report renderer + e2e test |
| Consent captured before processing | 100% | DB constraint + test |
| Reviewer median turnaround | < 24 h | review queue timings |
| Consumer comprehension (pilot, n≥30) | ≥ 80% correctly restate the next step | moderated pilot |
| Deletion requests completed | 100% within 30 days | audit log |

Explicitly **not** tracked as success: diagnostic accuracy. We have no validated ground truth in Indian patients.

---

## 6. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| A false "green" on a genuinely sick patient | Critical | Conservative triage; "cannot assess" over guesses; emergency wording on any red flag; never claim certainty |
| Regulatory reclassification as a device | High | Narrow claims, human-in-the-loop, wording policy tests, regulatory consultant before public launch |
| No Indian validation data | High | Label as unvalidated everywhere; build consented data collection from day 1; pilot with a teaching hospital |
| OCR errors on printed reports change the meaning | High | Show extracted text for confirmation before analysis; never silently "fix" numbers |
| PDPD/DPDP non-compliance | High | Data minimisation, residency, deletion, audit, DPIA before launch |
| Lab integration variance (machines, formats) | Medium | Start with 3 named machine families; refuse unknown formats explicitly |
| Doctor distrust after one bad output | Medium | Show confidence and limitations; make override one click; capture feedback |
| Cost of LLM/cloud inference at consumer scale | Medium | Caps per user/day; cache; local model option later |
| Language quality harming comprehension | Medium | Human clinical translation review, not raw MT |

---

## 7. Assumptions

1. Users can photograph a report legibly; a meaningful share cannot, hence the quality gate.
2. Clinics will accept a web app on a laptop; no install required.
3. Labs have a developer or an LIS vendor able to call a REST API.
4. A cardiologist can be retained per-review before launch (contract, not employment).
5. Public datasets are sufficient for a *demonstrable* baseline, not for clinical use.
6. Users accept a 30–60 s wait for an explanation.
7. Report branding matters enough to labs that they will pay for it.

---

## 8. Open questions (need answers before Phase 4 scope is frozen)

1. Is the first paid customer a lab or a clinic? This decides whether API-first or UI-first.
2. Do we launch consumer at all before a cardiologist is under contract? (Recommendation: clinic + lab only, consumer behind a waitlist.)
3. Which languages are launch-blocking? (Recommendation: English + Hindi + one regional matched to the pilot city.)
4. Is "branded report" a paid tier or included?
5. Who signs a verified report — a named cardiologist per case, or a lab's medical director?
6. What is the SLA for reviewer turnaround, and who is on the hook when it is missed?
