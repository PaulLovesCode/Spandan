"""Deterministic ECG measurement engine.

No model, no learning, no fabrications: every value is computed from the signal
or omitted. When the signal is flat or too short to measure, the result is
`cannot_assess` with a reason code (ADR-001, ADR-012).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Literal

import numpy as np
from scipy.signal import butter, filtfilt, find_peaks

from .schema import AxisMeasurement, CanonicalSignal, Measurement

Status = Literal["analysed", "cannot_assess"]

MIN_SAMPLING_RATE = 50.0
MIN_BEATS = 3
FLATLINE_MV = 0.02
MAX_BEATS_FOR_MEDIAN = 50
MIN_QRS_MS = 40.0
MAX_QRS_MS = 250.0
MIN_PR_MS = 80.0
MAX_PR_MS = 320.0
MIN_QT_MS = 180.0
MAX_QT_MS = 700.0


@dataclass
class MeasurementResult:
    status: Status
    measurements: list[Measurement] = field(default_factory=list)
    axes: dict[str, AxisMeasurement] = field(default_factory=dict)
    st_by_lead: dict[str, float] = field(default_factory=dict)
    beats: int = 0
    reasons: list[str] = field(default_factory=list)


def measure(signal: CanonicalSignal) -> MeasurementResult:
    data = np.asarray(signal.samples, dtype=float)
    fs = float(signal.samplingRateHz)
    leads = signal.leads

    if fs < MIN_SAMPLING_RATE:
        return MeasurementResult(status="cannot_assess", reasons=["sampling_rate_too_low"])

    if data.shape[1] < int(fs * 1.5):
        return MeasurementResult(status="cannot_assess", reasons=["signal_too_short"])

    if max(float(np.ptp(lead)) for lead in data) < FLATLINE_MV:
        return MeasurementResult(status="cannot_assess", reasons=["flatline"])

    lead_index = _analysis_lead(leads, data)
    filtered = _bandpass(data[lead_index], fs)
    peaks = _detect_r_peaks(filtered, fs)
    if len(peaks) < MIN_BEATS:
        return MeasurementResult(
            status="cannot_assess", reasons=["insufficient_beats"], beats=len(peaks)
        )

    rr_s = np.diff(peaks) / fs
    rr_mean = float(np.median(rr_s))
    if not 0.2 <= rr_mean <= 3.0:
        return MeasurementResult(
            status="cannot_assess", reasons=["implausible_rate"], beats=len(peaks)
        )
    heart_rate = 60.0 / rr_mean

    onset, offset, median_beats, baselines = _median_beat_fiducials(data, peaks, fs, lead_index)
    if median_beats is None:
        return MeasurementResult(
            status="cannot_assess", reasons=["insufficient_beats"], beats=len(peaks)
        )

    measurements: list[Measurement] = [
        _measurement("hr", "Heart rate", round(heart_rate, 1), "bpm"),
        _measurement("rr", "RR interval", round(rr_mean * 1000.0, 1), "ms"),
    ]

    pr_ms = _p_interval(median_beats, baselines, onset, fs, lead_index)
    if pr_ms is not None:
        measurements.append(_measurement("pr", "PR interval", round(pr_ms, 1), "ms"))
    if onset is not None and offset is not None:
        qrs_ms = (offset - onset) / fs * 1000.0
        if MIN_QRS_MS <= qrs_ms <= MAX_QRS_MS:
            measurements.append(_measurement("qrs", "QRS duration", round(qrs_ms, 1), "ms"))
        qt_ms = _qt_interval(median_beats, baselines, onset, offset, fs, lead_index)
        if qt_ms is not None:
            measurements.append(_measurement("qt", "QT interval", round(qt_ms, 1), "ms"))
            measurements.append(
                _measurement(
                    "qtc_bazett",
                    "QTc (Bazett)",
                    round(qt_ms / math.sqrt(rr_mean), 1),
                    "ms",
                )
            )
            measurements.append(
                _measurement(
                    "qtc_fridericia", "QTc (Fridericia)", round(qt_ms / math.cbrt(rr_mean), 1), "ms"
                )
            )

    axes = _axes(leads, median_beats, baselines, onset, offset, fs)
    st_by_lead = _st_segments(leads, median_beats, baselines, offset, fs)

    return MeasurementResult(
        status="analysed",
        measurements=measurements,
        axes=axes,
        st_by_lead=st_by_lead,
        beats=len(peaks),
    )


def _measurement(code: str, label: str, value: float, unit: str) -> Measurement:
    return Measurement(code=code, label=label, value=value, unit=unit)


def _analysis_lead(leads: list[str], data: np.ndarray) -> int:
    upper = [lead.upper().strip() for lead in leads]
    if "II" in upper:
        return upper.index("II")
    return _strongest_lead(data)


def _strongest_lead(data: np.ndarray) -> int:
    return int(np.argmax([float(np.std(lead)) for lead in data]))


def _bandpass(x: np.ndarray, fs: float) -> np.ndarray:
    nyquist = fs / 2.0
    high = min(15.0, nyquist * 0.9)
    if high <= 5.0:
        return x - float(np.mean(x))
    b, a = butter(2, [5.0 / nyquist, high / nyquist], btype="band")
    try:
        return filtfilt(b, a, x)
    except ValueError:
        return x - float(np.mean(x))


def _detect_r_peaks(filtered: np.ndarray, fs: float) -> np.ndarray:
    squared = np.square(filtered)
    window = max(1, int(0.08 * fs))
    envelope = np.convolve(squared, np.ones(window) / window, mode="same")
    ceiling = float(np.percentile(envelope, 99))
    if ceiling <= 0:
        return np.array([], dtype=int)

    candidates, _ = find_peaks(
        envelope,
        distance=max(1, int(0.28 * fs)),
        height=0.25 * ceiling,
        prominence=0.15 * ceiling,
    )

    # Snap each candidate to the largest absolute deflection nearby.
    reach = max(1, int(0.1 * fs))
    refined: list[int] = []
    for candidate in candidates:
        start = max(0, int(candidate) - reach)
        stop = min(len(filtered), int(candidate) + reach + 1)
        refined.append(start + int(np.argmax(np.abs(filtered[start:stop]))))
    return np.unique(np.asarray(refined, dtype=int))


def _median_beat_fiducials(
    data: np.ndarray, peaks: np.ndarray, fs: float, analysis: int
) -> tuple[int | None, int | None, np.ndarray | None, np.ndarray | None]:
    before = int(0.35 * fs)
    after = int(0.65 * fs)
    complete = [int(peak) for peak in peaks if peak - before >= 0 and peak + after < data.shape[1]]
    if len(complete) < MIN_BEATS:
        return None, None, None, None

    if len(complete) > MAX_BEATS_FOR_MEDIAN:
        take = np.linspace(0, len(complete) - 1, MAX_BEATS_FOR_MEDIAN).round().astype(int)
        complete = [complete[index] for index in take]

    beats = np.stack([data[:, peak - before : peak + after] for peak in complete], axis=0)
    median_beats = np.median(beats, axis=0)
    baselines = np.median(median_beats[:, : max(1, int(0.05 * fs))], axis=1)

    trace = median_beats[analysis] - baselines[analysis]
    r_index = before
    peak_abs = float(np.max(np.abs(trace)))
    threshold = max(0.05, 0.1 * peak_abs)
    onset = _walk_left(trace, r_index, threshold)
    offset = _walk_right(trace, r_index, threshold)
    return onset, offset, median_beats, baselines


def _walk_left(trace: np.ndarray, index: int, threshold: float) -> int | None:
    quiet = 0
    for cursor in range(index, -1, -1):
        if abs(float(trace[cursor])) < threshold:
            quiet += 1
            if quiet >= 5:
                return cursor + quiet
        else:
            quiet = 0
    return None


def _walk_right(trace: np.ndarray, index: int, threshold: float) -> int | None:
    quiet = 0
    for cursor in range(index, len(trace)):
        if abs(float(trace[cursor])) < threshold:
            quiet += 1
            if quiet >= 5:
                return cursor - quiet + 1
        else:
            quiet = 0
    return None


def _p_interval(
    median_beats: np.ndarray,
    baselines: np.ndarray,
    onset: int | None,
    fs: float,
    analysis: int,
) -> float | None:
    if onset is None:
        return None
    trace = median_beats[analysis] - baselines[analysis]
    end = onset - max(1, int(0.02 * fs))
    start = max(0, onset - int(0.3 * fs))
    if end <= start:
        return None

    region = trace[start:end]
    peak_abs = float(np.max(np.abs(region)))
    threshold = max(0.03, 0.05 * float(np.max(np.abs(trace))))
    if peak_abs < threshold:
        return None

    p_peak = start + int(np.argmax(np.abs(region)))
    p_onset = p_peak
    while p_onset > start and abs(float(trace[p_onset])) > threshold * 0.5:
        p_onset -= 1
    pr_ms = (onset - p_onset) / fs * 1000.0
    return pr_ms if MIN_PR_MS <= pr_ms <= MAX_PR_MS else None


def _qt_interval(
    median_beats: np.ndarray,
    baselines: np.ndarray,
    onset: int | None,
    offset: int | None,
    fs: float,
    analysis: int,
) -> float | None:
    if onset is None or offset is None:
        return None
    trace = median_beats[analysis] - baselines[analysis]
    start = offset + max(1, int(0.04 * fs))
    end = min(len(trace) - 1, offset + int(0.5 * fs))
    if end <= start:
        return None

    region = trace[start:end]
    peak_abs = float(np.max(np.abs(region)))
    threshold = max(0.05, 0.08 * peak_abs)
    if peak_abs < max(0.05, 0.05 * float(np.max(np.abs(trace)))):
        return None

    t_peak = start + int(np.argmax(np.abs(region)))
    t_end = t_peak
    quiet = 0
    while t_end < end:
        if abs(float(trace[t_end])) < threshold * 0.5:
            quiet += 1
            if quiet >= 5:
                t_end -= quiet
                break
        else:
            quiet = 0
        t_end += 1

    qt_ms = (t_end - onset) / fs * 1000.0
    return qt_ms if MIN_QT_MS <= qt_ms <= MAX_QT_MS else None


def _net_area(trace: np.ndarray, start: int | None, stop: int | None) -> float | None:
    if start is None or stop is None or stop <= start:
        return None
    return float(np.sum(trace[start:stop]))


def _axes(
    leads: list[str],
    median_beats: np.ndarray,
    baselines: np.ndarray,
    onset: int | None,
    offset: int | None,
    fs: float,
) -> dict[str, AxisMeasurement]:
    upper = [lead.upper().strip() for lead in leads]
    if "I" not in upper or "AVF" not in upper:
        return {}
    lead_i = upper.index("I")
    lead_avf = upper.index("AVF")
    trace_i = median_beats[lead_i] - baselines[lead_i]
    trace_avf = median_beats[lead_avf] - baselines[lead_avf]

    axes: dict[str, AxisMeasurement] = {}
    net_i = _net_area(trace_i, onset, offset)
    net_avf = _net_area(trace_avf, onset, offset)
    if net_i is not None and net_avf is not None:
        axes["qrs"] = AxisMeasurement(
            leadA="I", leadB="AVF", degrees=round(math.degrees(math.atan2(net_avf, net_i)), 1)
        )

    if onset is not None:
        p_start = max(0, onset - int(0.3 * fs))
        net_i = _net_area(trace_i, p_start, onset)
        net_avf = _net_area(trace_avf, p_start, onset)
        if net_i is not None and net_avf is not None:
            axes["p"] = AxisMeasurement(
                leadA="I", leadB="AVF", degrees=round(math.degrees(math.atan2(net_avf, net_i)), 1)
            )

    if offset is not None:
        t_end = min(len(trace_i) - 1, offset + int(0.45 * fs))
        net_i = _net_area(trace_i, offset, t_end)
        net_avf = _net_area(trace_avf, offset, t_end)
        if net_i is not None and net_avf is not None:
            axes["t"] = AxisMeasurement(
                leadA="I", leadB="AVF", degrees=round(math.degrees(math.atan2(net_avf, net_i)), 1)
            )
    return axes


def _st_segments(
    leads: list[str],
    median_beats: np.ndarray,
    baselines: np.ndarray,
    offset: int | None,
    fs: float,
) -> dict[str, float]:
    if offset is None:
        return {}
    start = offset + max(1, int(0.06 * fs))
    stop = min(median_beats.shape[1], start + max(1, int(0.02 * fs)))
    segments: dict[str, float] = {}
    for index, lead in enumerate(leads):
        if stop <= start:
            continue
        level = float(np.mean(median_beats[index, start:stop]) - baselines[index])
        segments[lead] = round(level, 3)
    return segments
