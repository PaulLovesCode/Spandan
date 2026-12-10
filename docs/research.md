# Research: AI-assisted ECG analysis for India

Status: Phase 1 draft. Written 2026-12-10.
Legend: `[VERIFIED]` = checked against the linked source during this phase. `[UNVERIFIED]` = plausible but not confirmed here — treat as a lead, not a fact. `[EXPERT REVIEW]` = needs a clinician, lawyer, or regulatory consultant before it can influence product behaviour.

---

## 1. Existing products and open-source projects

### 1.1 Commercial / clinical systems

| Product | What it does | Relevance and gaps for India |
|---|---|---|
| AliveCor KardiaMobile / KardiaPro | Single-lead consumer ECG + AI AF detection; cleared by US FDA for AF and QT-related indications | Consumer trust benchmark. Single lead only, no 12-lead report, not integrated with ABDM. Indian pricing and support are a barrier for mass use. |
| Apple Watch ECG app | Single-lead ECG with AF classification | Same limits. Its classification is explicitly "not a diagnosis", which matches our framing. |
| Cardiologs (Philips) | Deep-learning 12-lead ECG interpretation for clinicians | Closest competitor to the lab/clinic surface. Enterprise sales, no Indian report conventions, no local-language consumer layer. |
| PMcardio / Powerful Medical | AI-assisted STEMI (occlusion MI) detection from 12-lead ECGs | Proves the "critical finding → escalate now" flow works commercially. CE-marked; we cannot copy that regulatory posture without a licence. |
| Tricog Health (Bengaluru) | Cloud ECG interpretation with cardiologist over-read, deployed in Indian clinics. `[UNVERIFIED]` for current scale and claims — verify from their site before citing | Closest Indian analog and the most realistic competitor for labs/clinics. Establishes that "AI pre-read + doctor sign-off" is the market-accepted model here. |
| Anumana (Mayo Clinic) | AI-ECG for low ejection fraction and other screening indications | Shows the future direction: screening for conditions not visible to a human reader. Out of scope for us. |

Sources: manufacturer sites and `[UNVERIFIED]` press material. No clinical accuracy claims from this table should be reused in our product.

### 1.2 Open-source building blocks

| Project | License | Use |
|---|---|---|
| `wfdb-python` — https://github.com/MIT-LCP/wfdb-python | MIT | Read/write WFDB (`.hea`/`.dat`), the format of PTB-XL and MIT-BIH. This is the ingestion backbone for raw signal files. |
| `torch_ecg` — https://github.com/DeepPSP/torch_ecg | MIT | Reference implementations and PTB-XL baselines. Heavy dependency; use only in the offline training repo, not the API process. |
| NeuroKit2 — https://github.com/neuropsychology/NeuroKit | MIT | Signal cleaning, R-peak detection, HRV. Practical Python baseline. |
| `biosppy`, HeartPy (https://github.com/paulvangentcom/heartrate_analysis_python) | MIT / **GPL-3.0** | HeartPy must not be linked into a proprietary service — GPL. `[VERIFIED from project licenses; re-check on the exact version we pin]` |
| PhysioNet Challenge 2020/2021 code | varies per team | Reference models for 12-lead classification. Useful for the evaluation harness, not for shipping. |
| ECG image digitization (Challenge 2024) | n/a | See §2. |

### 1.3 Gaps we can actually exploit

1. **Report format mismatch.** Indian ECG machines (BPL, Schiller, GE MAC, Nihon Kohden, Contec) emit paper or PDF reports with different layouts and wording. No tool preserves the original machine impression *next to* the AI opinion. That side-by-side is the cheapest trust feature we can build.
2. **No Indian calibration.** Every public training set is German, US, or Chinese. Indian chest geometry, lead placement habits, and machine filters differ. Nobody validates locally, and we cannot claim otherwise.
3. **Language.** Consumer-facing explanations in Indian languages with health literacy in mind are effectively absent.
4. **ABDM blindness.** Almost no ECG tool emits FHIR `DiagnosticReport`/`Observation` or works with ABHA. This is a differentiator for labs that must connect to ABDM.
5. **Regulatory clarity is the moat.** A licensed Class B/C SaMD path (see §4) is expensive; most competitors avoid it by staying "informational". We must decide explicitly which side of that line we sit on.

---

## 2. Digitizing ECGs from photos and PDFs

Three distinct pipelines, in ascending order of risk:

| Input | Method | Risk | Phase |
|---|---|---|---|
| Machine PDF with text layer | Extract text + vector lines (`pdfplumber`, `pypdf`); parse the printed interpretation and measurements | Low — we are re-reading the machine's own output | MVP |
| Photo / scan of a report | OCR (Tesseract or PaddleOCR) for the printed text block | Medium — OCR errors on drug names, units, numbers | MVP (consumer path a) |
| Photo / scan of the waveform itself | Grid detection → lead segmentation → per-column trace extraction → mV/ms reconstruction | High — reconstruction error can silently invent ST changes | v2, gated |

Key engineering facts for waveform digitization:

- Standard paper: **25 mm/s, 10 mm/mV**. At 300 dpi this is ~2.95 px/mm, so 1 mV ≈ 29.5 px vertically and 1 s ≈ 74 px horizontally. Grid calibration must be derived from the image itself, not assumed.
- Required preprocessing: deskew (Hough transform), perspective correction, glare/blur scoring (Laplacian variance, specular mask), grid removal (morphology on the red/black grid), lead layout detection (4×3 + rhythm strip, 3×4, 6×2), then per-lead cropping.
- Digitization error is measurable: after reconstruction, compare the beat morphology and intervals against the printed measurements on the same page. If they disagree beyond a threshold, return **cannot assess** rather than a lower-confidence guess.
- The PhysioNet/CinC 2024 Challenge targeted exactly this problem and is the current public benchmark: https://physionet.org/content/challenge-2024/ `[VERIFIED: challenge exists and is about ECG image digitization]`

**Scoping recommendation:** ship consumer mode (a) — *read and explain what the machine already printed* — first. It needs OCR plus a language model, has a far smaller failure surface, and still delivers the user's actual need ("what does this say, is it serious"). Waveform digitization ships behind a flag, with "cannot assess" as the default outcome until it is validated on Indian paper.

---

## 3. Public datasets and licenses

| Dataset | Size | Origin | License | Notes |
|---|---|---|---|---|
| **PTB-XL** — https://physionet.org/content/ptb-xl/1.0.3/ | 21,799 12-lead ECGs, 18,869 patients, 10 s, 500/100 Hz | Germany (PTB), Schiller devices, 1989–1996 | **CC BY 4.0** `[VERIFIED]` | SCP-ECG statements, cardiologist-annotated, patient-stratified folds. Best starting point for a baseline model. |
| **MIMIC-IV-ECG** — https://physionet.org/content/mimic-iv-ecg/1.0/ | ~800,000 ECGs, ~160,000 patients | USA (BIDMC), 2008–2019 | **ODbL v1.0** `[VERIFIED]` | Open access as of v1.0, but **ODbL is share-alike for the database** — a derived public database inherits it. Model weights are not the database, but get legal advice before publishing derived data. |
| **MIT-BIH Arrhythmia** — https://physionet.org/content/mitdb/1.0.0/ | 48 half-hour 2-lead records | USA | ODC-BY 1.0 `[UNVERIFIED — confirm on the dataset page]` | Beat-level arrhythmia labels. Useful for rhythm/AF work, not 12-lead interpretation. |
| **Chapman-Shaoxing / Ningbo** (`ecg-arrhythmia`) — https://physionet.org/content/ecg-arrhythmia/1.0.0/ | 10,646 12-lead ECGs | China | ODC-BY 1.0 `[UNVERIFIED — confirm]` | Large, Chinese population, good for rhythm classes. |
| **CPSC 2018 / CPSC 2020** | ~6,877 / ~11,000 | China | Research-use terms `[VERIFIED: competition terms restrict commercial use — read before training]` | Not clearly usable commercially. |
| **PTB Diagnostic ECG** | 549 records | Germany | ODC-BY 1.0 `[UNVERIFIED]` | Small, useful for MI morphology. |
| **Indian 12-lead dataset** | — | — | — | **None found that is public, licensed, and large enough to train on.** `[UNVERIFIED — absence of evidence, not proof of absence]` This is the single biggest product risk. |

Licensing rules we must follow:

- Attribution for CC BY (PTB-XL) in any paper, model card, and README.
- ODbL (MIMIC-IV-ECG) share-alike applies to *databases*, so never republish a merged "our dataset" from it. Keep derived artefacts internal.
- Do not train on CPSC data for a commercial product without written clarification of terms.
- Record the exact dataset version and license hash in the model card.

**Bias statement (required in product and docs):** every public dataset above is non-Indian. Published performance will not transfer cleanly to Indian patients, Indian lead-placement practice, or Indian machine filters. No accuracy number from these datasets may appear in user-facing copy.

---

## 4. Indian regulatory landscape

### 4.1 CDSCO / Medical Device Rules 2017

- Medical devices in India are governed by the **Medical Devices Rules, 2017** (MDR 2017), notified under the Drugs and Cosmetics Act, effective 1 January 2018. Portal: https://cdsco.gov.in `[VERIFIED: root portal]`
- MDR 2017 defines a medical device by *intended use*: diagnosis, prevention, monitoring, treatment or alleviation of disease. Software with a diagnostic or monitoring intended use is therefore **Software as a Medical Device (SaMD)** and needs to be treated as a device, not as a website feature. `[EXPERT REVIEW]`
- Classification runs **Class A (low) to D (high)** per the First Schedule, based on risk, invasiveness, and duration of use. A 12-lead ECG interpretation aid would plausibly land at Class B or C; the exact class depends on the claims we make, not on the algorithm. That is the key strategic lever: *narrower claims = lower class*.
- Licensing is via the State Licensing Authority (Class A/B) or Central Licensing Authority (Class C/D), with a Quality Management System (ISO 13485), technical file, clinical evaluation, and post-market surveillance / materiovigilance obligations.
- **No dedicated AI/ML medical device regulation has been notified** that I could verify. `[UNVERIFIED — check for 2024–2026 CDSCO guidance/circulars before filing]`

**Positioning consequence:** a product that says *"AI-assisted analysis, not a diagnosis, must be reviewed by a doctor"* and never issues a standalone diagnosis is in a materially different regulatory position from one that outputs "normal ECG" as a verdict. This is why the human-in-the-loop requirement in the brief is not just an ethics feature — it is the regulatory strategy.

### 4.2 ABDM / ABHA / FHIR

- **ABDM** (Ayushman Bharat Digital Mission) — https://abdm.gov.in `[VERIFIED: root portal]`. Building blocks relevant to us: **ABHA** (health ID), **Health Facility Registry (HFR)**, **Healthcare Professionals Registry (HPR)**, and the **Health Information Exchange & Consent Manager (HIE-CM)**.
- Data exchange uses **FHIR R4** with Indian profiles published by NRCeS: https://nrces.in/ndhm/fhir/r4/ `[UNVERIFIED — confirm the current IG version at integration time]`. The resources we need are `Patient`, `DiagnosticReport`, `Observation`, `ImagingStudy` (for waveform attachments), and `Consent`.
- Integration requires sandbox credentials and, for production, registration as a HIP/HIU. That is a partnership/compliance task, not a coding task.
- ABDM consent artefacts are time-boxed and purpose-bound — our own consent model must be able to *map onto* them rather than conflict.

### 4.3 DPDP Act 2023

- **Digital Personal Data Protection Act, 2023** (Act 22 of 2023). Text: https://www.indiacode.nic.in `[VERIFIED: root portal; pin the exact Act PDF]`
- Core obligations: notice + free, specific, informed, unconditional consent; purpose limitation; data minimisation; accuracy; storage limitation; security safeguards; breach notification to the Data Protection Board and affected principals; grievance redressal; erasure on withdrawal.
- Data Principal rights: access, correction, erasure, grievance redressal, nomination.
- **Significant Data Fiduciary (SDF)** designation brings extra duties: DPIA, independent audit, DPO in India, algorithmic due-diligence. A health platform at scale is a likely SDF candidate. `[EXPERT REVIEW]`
- Cross-border transfer is permitted by default but the Government may restrict to a notified allow-list. **India data residency is therefore a policy choice we are making for trust, not a strict statutory requirement** — state that honestly rather than implying the law forces it. `[VERIFIED: DPDP allows transfer subject to notified restrictions]`
- Health data is not a separate special category under DPDP (unlike GDPR Art. 9), but it is obviously sensitive in practice and triggers the highest care.
- **Children:** under-18 data needs verifiable parental consent. Our consumer flow must block or gate minors. `[EXPERT REVIEW]`
- **DPDP Rules:** a draft was published for consultation in January 2025; the final rules' notification status must be checked before launch. `[UNVERIFIED — do not state "rules are in force" without checking meity.gov.in]`
- Penalties are substantial (up to ₹250 crore for security-safeguard failures). `[VERIFIED from the Act text as commonly cited — re-read the schedule]`

### 4.4 Telemedicine and clinical advice

- **Telemedicine Practice Guidelines, 2020** (MoHFW, part of the IMC Regulations) — https://www.mohfw.gov.in `[VERIFIED: root portal]`. Relevant because consumer "what to do next" guidance edges toward medical advice. The safe pattern: triage + "see a doctor / go to emergency" + no drug names, no doses, no diagnosis.

---

## 5. Indian ECG report conventions

There is **no single Indian ECG reporting standard**; the brief is correct. What Indian labs actually print converges on this field set:

```
Patient block : name, age/sex, patient ID, date/time, referring doctor
Technical     : paper speed (25 mm/s), gain (10 mm/mV), filter (0.05–150 Hz), device
Measurements  : HR (bpm), PR (ms), QRS duration (ms), QT (ms), QTc (ms + formula),
                P/QRS/T axis (degrees), RR interval
Rhythm        : sinus / atrial / junctional / ventricular, rate, regularity
Morphology    : per-lead ST elevation/depression, T inversion, Q waves, R progression
Impression    : one-to-three line summary, normal or abnormal
Comments      : machine-generated vs clinician over-read, signatures
```

Interpretive anchors we should align to (all `[VERIFIED as published guidelines]`, exact DOI to be pinned in `REPORT_SPEC.md`):

- **AHA/ACCF/HRS Recommendations for the Standardization and Interpretation of the Electrocardiogram**, Parts I–VI (Kligfield et al., JACC 2007; Wagner/Rautaharju et al., JACC 2009). Part I covers standardization; Part VI covers acute ischaemia/infarction.
- **Fourth Universal Definition of Myocardial Infarction (2018)** — defines STEMI/occlusion criteria and the troponin-independent ECG criteria.
- **AHA/ACC/HRS guideline for management of patients with supraventricular tachycardia (2015)** and the **2014 AF guideline** for rate/rhythm thresholds used in triage rules.
- **Cardiological Society of India (CSI)** — publishes clinical practice guidelines; I found no public CSI *ECG reporting* standard. `[UNVERIFIED — ask a CSI member; this is exactly the kind of thing a pilot partner supplies]`

---

## 6. What this research changes about the plan

1. **Consumer path is OCR-first, not waveform-first.** Lower regulatory surface, faster to ship, and it is what users actually want.
2. **No accuracy claims anywhere.** Instead: model confidence, coverage ("cannot assess"), and a visible "not clinically validated in Indian populations" statement.
3. **Report spec is a data contract, not a design.** Machine measurements, AI findings, and clinician over-read must be stored and displayed as three separate, individually attributed layers.
4. **Regulatory class is decided by wording.** Build a testable wording policy (forbidden phrases) from day one, so the product cannot drift into making diagnostic claims.
5. **Data collection must start in MVP**, not later: consented, de-identified, with clinician feedback captured at the point of review.

---

## 7. Open research questions

| # | Question | Owner | Why it blocks |
|---|---|---|---|
| R1 | Does a diagnostic-intent SaMD classification apply to a "human-reviewed, non-diagnostic" report? | Regulatory consultant | Decides whether we need an MDR licence before public launch |
| R2 | Are DPDP Rules in force, and does a health platform at our projected scale qualify as an SDF? | Lawyer | Determines audit, DPIA, and DPO obligations |
| R3 | Which Indian ECG machine models dominate our pilot labs, and what do their PDFs contain? | Pilot partner | Drives the parser list and OCR tuning |
| R4 | Does any Indian institution hold a licensed 12-lead dataset we could validate against? | Clinical advisor | Without it, no local validation is possible |
| R5 | Is ABDM integration required by our first labs, or a differentiator? | Sales/pilot | Changes the MVP scope materially |
