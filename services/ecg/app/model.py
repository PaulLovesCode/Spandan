"""Model adapter boundary.

The measurement engine is deterministic; a model is optional and always
advisory. The stub returns no findings and zero confidence so the pipeline can
be built and tested before any model exists (ADR-012).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

from .measure import MeasurementResult
from .schema import CanonicalSignal


@dataclass
class ModelFinding:
    code: str
    label: str
    confidence: float
    lead_refs: list[str] = field(default_factory=list)
    evidence: dict[str, str | float | bool | None] = field(default_factory=dict)


@dataclass
class ModelOutput:
    findings: list[ModelFinding]
    confidence: float
    coverage: str


class ModelAdapter(Protocol):
    name: str
    version: str

    def analyze(self, signal: CanonicalSignal, measurements: MeasurementResult) -> ModelOutput: ...


class StubAdapter:
    """Returns nothing on purpose. A stub that guessed would be worse than none."""

    name = "stub"
    version = "0.1.0"

    def analyze(self, signal: CanonicalSignal, measurements: MeasurementResult) -> ModelOutput:
        return ModelOutput(findings=[], confidence=0.0, coverage="none")


def default_adapter() -> ModelAdapter:
    return StubAdapter()
