# Report specification

Version 0.1 · Phase 2 draft. Field thresholds marked `[CLINICAL]` need cardiologist sign-off.

There are three renderers over one data contract. The contract is the source of truth; the renderers only choose which fields to show and how to phrase them.

---

## 1. The report data contract

```ts
type ReportPayload = {
  meta: {
    reportId: string;
    kind: "consumer" | "clinic" | "lab";
    language: string;            // BCP-47, e.g. "hi-IN"
    generatedAt: string;         // ISO 8601 +05:30
    status: "draft" | "ai_only" | "verified";
    modelVersion: string;        // never shown raw to consumers
    coverage: "cannot_assess" | "partial" | "full";
    confidence: number | null;   // 0..1, null when coverage = cannot_assess
    qrToken: string;             // resolves to /v/{token}
  };
  patient: {
    displayName: string;         // redacted for share links
    ageYears: number | null;
    sex: "female" | "male" | "other" | "unknown";
    patientRef: string;          // org-scoped ID, never a national ID
    recordedAt: string | null;
  };
  technical: {
    source: "raw_signal" | "machine_pdf" | "photo" | "wearable";
    deviceLabel: string | null;  // e.g. "BPL 108T"
    paperSpeedMmPerSec: 25 | 50 | null;
    gainMmPerMv: 10 | 20 | null;
    leads: string[];             // ["I","II","III","aVR","aVL","aVF","V1".."V6"]
    samplingHz: number | null;
    durationSec: number | null;
    filters: string | null;
  };
  measurements: Measurement[];   // { code, label, value, unit, refRange, source }
  machineImpression: {           // the machine's own text, untouched
    text: string;
    confidence: number;          // OCR confidence
    pages: number[];
  } | null;
  findings: Finding[];
  triage: {
    level: "red" | "amber" | "green" | "unknown";
    reasonCodes: string[];
    nextStep: string;            // localized, template-driven
  };
  review: {
    reviewerName: string | null;
    reviewerRegNo: string | null;
    reviewedAt: string | null;
    decision: "verified" | "overridden" | "rejected" | null;
    notes: string | null;
  } | null;
  limitations: string[];         // localized
  disclaimers: string[];         // from COMPLIANCE.md §3, verbatim
};
```

`Measurement.source` is `"machine" | "ai" | "reviewer"` and must be shown as a superscript. A reviewer's measurement overrides the AI's, but the AI's value stays in the record.

---

## 2. Field set

| Code | Label (EN) | Unit | Reference | Source | Notes |
|---|---|---|---|---|---|
| `hr` | Heart rate | bpm | 60–100 | machine + ai | |
| `rhythm` | Rhythm | — | sinus | ai + reviewer | Enum: `sinus`, `sinus_arrhythmia`, `af`, `flutter`, `svt`, `vt`, `paced`, `other`, `indeterminate` |
| `pr` | PR interval | ms | 120–200 | machine + ai | Needs ≥ 2 visible P waves |
| `qrs` | QRS duration | ms | 80–120 | machine + ai | |
| `qt` | QT interval | ms | 350–440 | ai | Requires T-end detection |
| `qtc_bazett` | QTc (Bazett) | ms | < 440 (M) / < 460 (F) | ai | Over-corrects at high HR — always show formula |
| `qtc_fridericia` | QTc (Fridericia) | ms | < 440 | ai | Preferred when HR > 100 |
| `axis_p` | P-wave axis | ° | 0–75 | ai | |
| `axis_qrs` | QRS axis | ° | −30–90 | machine + ai | |
| `axis_t` | T-wave axis | ° | −15–75 | ai | |
| `st_deviation` | ST deviation per lead | mm (0.1 mV) | ≤ 1 mm limb, ≤ 2 mm precordial | ai | Per-lead array, not one number |
| `r_progression` | R-wave progression | — | normal | ai | `poor`, `normal`, `early`, `late` |
| `q_waves` | Pathological Q waves | — | absent | ai | Lead list + width/depth |
| `t_inversion` | T-wave inversion | — | absent | ai | Lead list |
| `rr_variability` | RR variability | ms | — | ai | Only when ≥ 10 beats |
| `quality` | Signal/print quality | score 0–100 | ≥ 70 | system | Below 40 → cannot assess |

Any measurement the pipeline cannot derive is `null` and renders as `—` with a tooltip "not measurable from this input". Never render 0 or a guess.

---

## 3. Triage mapping

| Level | Colour | Meaning | Next step copy (template) |
|---|---|---|---|
| `red` | `#B42318` | A finding that needs emergency care now | "Call 108 or go to the nearest emergency department now. Do not wait for an appointment." |
| `amber` | `#B54708` | Abnormal; needs a doctor within days | "Show this to a doctor in the next 24–48 hours." |
| `green` | `#067647` | Nothing urgent found in this input | "No urgent finding in this reading. Keep your regular check-ups and discuss this with your doctor." |
| `unknown` | `#475467` | Cannot assess (quality, unsupported input, no coverage) | "We could not read this report reliably. Please upload a clearer photo or show it to a doctor." |

Green is **never** rendered as "normal" or "healthy". Colour must never be the only signal: every level also carries an icon, a text label, and the sentence above (colour-blind safety).

---

## 4. Layouts

### 4.1 Consumer (mobile-first, single column)

```
┌──────────────────────────────────────┐
│ ⚠ Computer-generated, not a diagnosis│  <- sticky, cannot scroll away
├──────────────────────────────────────┤
│  ● GREEN   NOTHING URGENT FOUND      │  <- triage block, icon + label + colour
│  No urgent finding in this reading.  │
│  Discuss it with your doctor.        │
├──────────────────────────────────────┤
│  What the machine said               │  <- collapsible, OCR verbatim
│  "Sinus rhythm. HR 78. ..."          │
├──────────────────────────────────────┤
│  What this means, in simple words    │  <- 3-6 short paragraphs, grade-8 reading
│  ...                                 │
├──────────────────────────────────────┤
│  Your numbers                        │
│  Heart rate        78 bpm   ✓        │
│  PR interval       160 ms   ✓        │
│  QTc               470 ms   ⚠        │
├──────────────────────────────────────┤
│  What to do next                     │  <- 1-3 bullets, no drugs, no doses
├──────────────────────────────────────┤
│  What we could not tell              │  <- coverage + limitations, honest
├──────────────────────────────────────┤
│  Words you may see   [glossary]      │
├──────────────────────────────────────┤
│  Generated 10 Dec 2026 · Not reviewed│
│  by a doctor · Delete my data        │
└──────────────────────────────────────┘
```

Rules: no more than 120 words per explanation block; no medical abbreviations without an inline glossary entry; no numerical accuracy claims; the language switcher is always visible.

### 4.2 Clinic (screen + A4 print)

```
Header       Clinic name · doctor · date/time · patient name, age/sex, ref
Left column  Machine impression (verbatim, labelled "Machine")
             | AI findings, each with confidence and severity chip
             | Reviewer block (empty with "Not reviewed" until verified)
Right column Measurements table (machine | AI | reviewer columns)
             Lead grid snapshot (v1) or the source image thumbnail (MVP)
Footer       Disclaimers, page x of y, QR
```

Three-column measurement table is the trust feature: the doctor can see at a glance where the AI disagrees with the machine.

### 4.3 Lab (A4, branded)

Identical to clinic plus: lab logo and address, accession number and barcode, referring doctor, "AI-assisted analysis — reviewed by Dr. X, Reg. No. Y" block, signature line, QR verification link, and a page-2 appendix with per-lead measurements.

Layout must survive: 1-page and 2-page output, 6 languages, long patient names, and grayscale printing.

---

## 5. QR verification

`qrToken` → `GET /v/{token}` → a public page showing: report ID, issue date, whether it was reviewed, the reviewing clinician's name and registration number, and a hash of the report payload. It must **not** show clinical content by default; the token is unguessable but the page is public, so it shows provenance only. A second, longer token unlocks the full PDF for the patient.

This is the cheapest defence against a screenshot being passed off as a verified report.

---

## 6. Plain-language glossary

Terms and their approved consumer definitions. These are the only allowed substitutions in consumer copy.

| Term | Consumer phrasing (EN) | Notes for translation |
|---|---|---|
| ECG / EKG | "a recording of your heart's electrical signals" | Keep the acronym after first use |
| Sinus rhythm | "the heart's normal pacemaker is in charge" | Avoid "sinus" alone — it confuses (sinuses) |
| Arrhythmia | "an uneven or unusual heart rhythm" | |
| Bradycardia | "heart beating more slowly than usual" | Include the number |
| Tachycardia | "heart beating faster than usual" | |
| Atrial fibrillation | "an uneven heartbeat from the upper chambers" | Never "irregular heartbeat" alone |
| PVC | "an extra beat" | |
| PR / QRS / QT | "the time between parts of each heartbeat" | Show the number with the unit |
| QTc | "a measure of how long the heart takes to reset between beats" | |
| Axis | "the direction the heart's signal travels" | |
| ST segment | "the part of the trace that can show a reduced blood supply" | Do not say "heart attack" |
| Ischaemia | "reduced blood flow to the heart muscle" | |
| Infarction | "damage to heart muscle" | Never in consumer copy without a doctor |
| Hypertrophy | "thickening of a heart chamber" | |
| Block (AV block, bundle branch block) | "a delay in the heart's electrical pathway" | |
| Leads | "the sensors placed on the body" | |
| Artifact | "noise or movement in the recording" | |
| Cannot assess | "we could not read this reliably" | Required phrase, not "inconclusive" |
| AI-assisted | "a computer helped analyse this, a doctor has the final word" | Never "AI doctor" |

---

## 7. Multilingual strategy

**Launch languages:** English, Hindi, Bengali, Tamil, Telugu, Marathi. All are LTR; no RTL work needed.

| Concern | Approach |
|---|---|
| Message storage | ICU message files per locale (`messages/{locale}.json`), typed keys, no concatenated strings |
| Numbers | Keep Western Arabic numerals (0–9) — standard in Indian clinical documents; do not localise digits |
| Units | Invariant: `bpm`, `ms`, `mm`, `°`. Translate only the label, never the unit |
| Measurement names | Use the glossary table, not literal translation; e.g. Hindi "हृदय गति" not "दिल की धड़कन की गति" where space is tight |
| Reading level | Target grade 8 / Class 8 comprehension; verified by a comprehension test in the pilot, not by Flesch score alone |
| Translation source | Professional translation with **clinical review** by a doctor who speaks the language. Machine translation is a draft only and must be labelled as such in the source file |
| Critical strings | Emergency copy and disclaimers are translated once, reviewed twice, and frozen — no inline edits |
| Fallback | Missing key → English + a build-time error in CI. Never render a raw key to a user |
| Fonts | Noto Sans Devanagari / Bengali / Tamil / Telugu subsets, self-hosted, with `font-display: swap` |
| Testing | Visual regression per locale at 360 px and 1440 px; no fixed-width buttons; check line-height for Devanagari matras |

Rendering rules: never truncate a translated string with ellipsis in a critical instruction; allow the layout to grow. Every translated report carries the language name in the footer so a doctor knows what the patient is reading.

---

## 8. Report renderer acceptance criteria

1. Unverified report always contains the unverified label, in the report's language, above the fold on page 1 and in the PDF metadata.
2. Verified report always contains reviewer name, registration number, and verification timestamp, or it does not render as `verified`.
3. A `cannot_assess` report renders `unknown` triage and no findings list.
4. No measurement renders as `0`, `NaN`, or `undefined`; missing renders as `—`.
5. Every report page carries page number and report ID.
6. Grayscale print remains legible: triage uses icon + text, not colour alone.
7. PDF is text-searchable (not an image), under 2 MB, and A4.
8. QR resolves to the provenance page within 2 s on a 3G connection.
9. Exactly one disclaimer set per report, sourced from the compliance module — no copy-pasted variants.
10. Snapshot tests lock the layout for each locale; a copy change fails the build until the snapshot is reviewed.
