"""Synthetic ECG signals for tests.

Generated, not captured: no patient data and no device output. The waveform is
a plain P-QRS-T template repeated at a known rate, so every test can state the
true heart rate it expects. PTB-XL fixtures are deferred until a de-identified
subset is vendored; tests must not reach the network (AGENTS.md §6).
"""

from __future__ import annotations

import numpy as np

LEADS = ["I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6"]
SCALES = [1.0, 1.2, 0.4, -0.8, 0.5, 1.0, 0.6, 0.8, 1.0, 1.2, 1.1, 0.9]


def _gaussian(time: np.ndarray, center: float, sigma: float) -> np.ndarray:
    return np.exp(-0.5 * ((time - center) / sigma) ** 2)


def synthetic_signal(
    heart_rate_bpm: float,
    sampling_rate_hz: float = 500.0,
    duration_seconds: float = 10.0,
    noise_mv: float = 0.01,
) -> dict:
    """Returns a canonical-signal dict with the requested true heart rate."""
    sample_count = int(sampling_rate_hz * duration_seconds)
    time = np.arange(sample_count) / sampling_rate_hz
    rr = 60.0 / heart_rate_bpm

    template = np.zeros(sample_count)
    beat_time = 0.6
    while beat_time < duration_seconds - 0.6:
        template += 0.10 * _gaussian(time, beat_time - 0.16, 0.025)  # P
        template += -0.15 * _gaussian(time, beat_time - 0.02, 0.008)  # Q
        template += 1.00 * _gaussian(time, beat_time, 0.008)  # R
        template += -0.25 * _gaussian(time, beat_time + 0.02, 0.008)  # S
        template += 0.30 * _gaussian(time, beat_time + 0.28, 0.05)  # T
        beat_time += rr

    rng = np.random.default_rng(int(heart_rate_bpm * 100))
    samples = [
        (scale * template + rng.normal(0.0, noise_mv, sample_count)).round(6).tolist()
        for scale in SCALES
    ]
    return {
        "leads": LEADS,
        "samplingRateHz": sampling_rate_hz,
        "units": "mV",
        "samples": samples,
        "durationSeconds": sample_count / sampling_rate_hz,
        "calibration": {"gains": [1000.0] * len(LEADS), "baselines": [0.0] * len(LEADS)},
        "provenance": {"format": "csv", "source": "synthetic", "notes": ["Generated fixture"]},
    }


def flatline_signal(sampling_rate_hz: float = 500.0, duration_seconds: float = 10.0) -> dict:
    signal = synthetic_signal(60.0, sampling_rate_hz, duration_seconds, noise_mv=0.0)
    signal["samples"] = [[0.0] * len(signal["samples"][0]) for _ in signal["leads"]]
    return signal
