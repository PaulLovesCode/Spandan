from __future__ import annotations

import pytest

from app.measure import measure
from app.model import StubAdapter
from app.schema import CanonicalSignal
from tests.fixtures import flatline_signal, synthetic_signal

# 20 synthetic fixtures with known rates: the T-013 rate-accuracy gate.
RATES = [40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135]


def signal_of(data: dict) -> CanonicalSignal:
    return CanonicalSignal.model_validate(data)


@pytest.mark.parametrize("rate", RATES)
def test_heart_rate_within_five_bpm(rate: int) -> None:
    result = measure(signal_of(synthetic_signal(rate)))
    assert result.status == "analysed"
    heart_rate = next(item for item in result.measurements if item.code == "hr")
    assert abs(heart_rate.value - rate) <= 5


def test_clean_signal_yields_intervals_in_physiologic_ranges() -> None:
    result = measure(signal_of(synthetic_signal(75)))
    by_code = {item.code: item for item in result.measurements}
    assert by_code["pr"].value == pytest.approx(160, abs=40)
    assert by_code["qrs"].value == pytest.approx(60, abs=30)
    assert by_code["qt"].value == pytest.approx(400, abs=60)
    assert by_code["qtc_bazett"].value > by_code["qt"].value
    assert by_code["qtc_fridericia"].value > by_code["qt"].value


def test_flatline_cannot_assess() -> None:
    result = measure(signal_of(flatline_signal()))
    assert result.status == "cannot_assess"
    assert result.reasons == ["flatline"]
    assert result.measurements == []


def test_stub_never_returns_a_finding() -> None:
    signal = signal_of(synthetic_signal(75))
    result = measure(signal)
    output = StubAdapter().analyze(signal, result)
    assert output.findings == []
    assert output.confidence == 0.0


def test_single_record_analyses_within_two_seconds() -> None:
    import time

    signal = signal_of(synthetic_signal(80))
    started = time.perf_counter()
    measure(signal)
    assert time.perf_counter() - started < 2.0
