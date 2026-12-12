"""Request and response contract for the ECG analysis service.

Mirrors the canonical signal JSON in `src/lib/ingest/signal.ts` (ADR-011). The
two shapes are duplicated on purpose: one is TypeScript, one is Python, and the
wire format is the contract (ADR-003).
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator

UNSUPPORTED_FORMAT = "unsupported_format"
INVALID_SIGNAL = "invalid_signal"


class Calibration(BaseModel):
    gains: list[float] = Field(min_length=1)
    baselines: list[float] = Field(min_length=1)


class Provenance(BaseModel):
    format: Literal["wfdb", "csv"]
    source: str = Field(min_length=1)
    notes: list[str] = Field(default_factory=list)


class CanonicalSignal(BaseModel):
    leads: list[str] = Field(min_length=1)
    samplingRateHz: float = Field(gt=0)
    units: Literal["mV"]
    samples: list[list[float]] = Field(min_length=1)
    durationSeconds: float = Field(gt=0)
    calibration: Calibration
    provenance: Provenance

    @model_validator(mode="after")
    def check_shape(self) -> CanonicalSignal:
        lead_count = len(self.leads)
        if len(self.samples) != lead_count:
            raise ValueError("One sample array is required per lead")
        if len(self.calibration.gains) != lead_count:
            raise ValueError("One gain is required per lead")
        if len(self.calibration.baselines) != lead_count:
            raise ValueError("One baseline is required per lead")

        sample_count = len(self.samples[0])
        if any(len(lead) != sample_count for lead in self.samples):
            raise ValueError("All leads must have the same length")
        if any(len(lead) == 0 for lead in self.samples):
            raise ValueError("Every lead needs at least one sample")

        expected = sample_count / self.samplingRateHz
        if abs(self.durationSeconds - expected) > 0.001:
            raise ValueError("Duration must equal samples / sampling rate")
        return self


class Measurement(BaseModel):
    code: str
    label: str
    value: float
    unit: str


class AxisMeasurement(BaseModel):
    leadA: str
    leadB: str
    degrees: float


class Finding(BaseModel):
    code: str
    label: str
    confidence: float = Field(ge=0, le=1)
    leadRefs: list[str] = Field(default_factory=list)
    evidence: dict[str, str | float | bool | None] = Field(default_factory=dict)


class Coverage(BaseModel):
    leadCount: int
    analysedLeads: list[str]
    beats: int
    durationSeconds: float
    samplingRateHz: float
    modelCoverage: str


class ModelInfo(BaseModel):
    name: str
    version: str


class AnalysisResponse(BaseModel):
    status: Literal["analysed", "cannot_assess"]
    measurements: list[Measurement] = Field(default_factory=list)
    axes: dict[str, AxisMeasurement] = Field(default_factory=dict)
    stByLead: dict[str, float] = Field(default_factory=dict)
    findings: list[Finding] = Field(default_factory=list)
    confidence: float = Field(ge=0, le=1)
    coverage: Coverage
    model: ModelInfo
    reasons: list[str] = Field(default_factory=list)


class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody
