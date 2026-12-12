# T-027 — Waveform Digitization Spike

Status: **Spike documented (offline benchmark blocked on PhysioNet 2024 dataset download & clinician error threshold sign-off)**  
Date: 2026-12-12  
Owner: @ops-docs (spike documentation) / ML & Clinical Lead (execution & threshold sign-off)

---

## 1. Objective

Evaluate feasibility of reconstructing 12-lead ECG time-series waveforms (`10 s`, `500 Hz`) from scanned/photographed paper ECG images (PhysioNet/CinC Challenge 2024 image dataset) and establish whether reconstruction error is acceptable for downstream rhythm/morphology analysis.

Per `docs/TASKS.md` (T-027):
- Offline experiment on the PhysioNet 2024 image set; measured reconstruction error.
- **No product integration until error thresholds are agreed with a clinician.**

---

## 2. Proposed Evaluation Protocol

1. **Dataset:** PhysioNet 2024 ECG Image Digitization Challenge (synthetic + scanned paper ECGs with paired ground-truth WFDB signals).
   - *Limitation:* Public datasets are non-Indian; paper grid styles, thermal paper fading, and mobile camera lighting in Indian clinics/labs may differ (`AGENTS.md` §7.10).
2. **Preprocessing:**
   - Perspective correction & deskewing (Hough / grid-line detection).
   - Grid removal (color-space thresholding for red/pink/green/blue standard grids).
   - Lead-region segmentation (12-lead 3×4 + rhythm strip layout).
3. **Digitization Baseline:**
   - Column-wise trace extraction (Viterbi / shortest-path or UNet segmentation + skeletonization) calibrated against `25 mm/s` horizontal and `10 mm/mV` vertical grid scale.
4. **Metrics (per-lead & aggregate):**
   - **SNR (dB):** Signal-to-noise ratio between reconstructed and ground-truth waveform.
   - **RMSE (mV):** Root-mean-square voltage error.
   - **Pearson r:** Shape correlation per lead.
   - **Clinical interval preservation:** ΔHR (bpm), ΔQRS (ms), ΔQTc (ms), and ST-segment deviation error (mV) — critical for T-015 triage rules.

---

## 3. Per-Lead Error Distribution Template (To Be Populated on Execution)

| Lead | Samples (N) | Median RMSE (mV) | P95 RMSE (mV) | Median SNR (dB) | Median Pearson r | Notes |
|---|---|---|---|---|---|---|
| I | — | — | — | — | — | Pending PhysioNet 2024 run |
| II | — | — | — | — | — | Pending PhysioNet 2024 run |
| III | — | — | — | — | — | Pending PhysioNet 2024 run |
| aVR | — | — | — | — | — | Pending PhysioNet 2024 run |
| aVL | — | — | — | — | — | Pending PhysioNet 2024 run |
| aVF | — | — | — | — | — | Pending PhysioNet 2024 run |
| V1 | — | — | — | — | — | Pending PhysioNet 2024 run |
| V2 | — | — | — | — | — | Pending PhysioNet 2024 run |
| V3 | — | — | — | — | — | Pending PhysioNet 2024 run |
| V4 | — | — | — | — | — | Pending PhysioNet 2024 run |
| V5 | — | — | — | — | — | Pending PhysioNet 2024 run |
| V6 | — | — | — | — | — | Pending PhysioNet 2024 run |

---

## 4. Go / No-Go Recommendation

**Recommendation: NO-GO for Phase 4 MVP product integration (hold behind `[BLOCK]` until clinician thresholds are signed off).**

Rationale:
1. **Safety:** Reconstructing waveforms from degraded mobile photos introduces amplitude/ST-segment distortion risk. Feeding synthetic/reconstructed waveforms into automated triage rules without validated error bounds violates `AGENTS.md` §7.3–7.4.
2. **MVP Scope:** MVP already supports direct digital formats (WFDB, CSV, XML, DICOM) and PDF/image OCR + quality gates (`cannot_assess` on poor input).
3. **Unblock Criteria:**
   - Run offline benchmark on PhysioNet 2024 dataset in an isolated Python environment.
   - Cardiologist signs off on maximum acceptable ΔST (mV) and ΔQTc (ms) error thresholds.
   - Only then promote digitization to a gated `services/ecg` pipeline stage.
