"""FastAPI entry point for ECG analysis.

One endpoint: canonical signal JSON in, measurements + findings + confidence +
coverage out. The service has no database, no PHI storage, and no network calls
(ADR-003).
"""

from __future__ import annotations

from fastapi import FastAPI

from .measure import measure
from .model import default_adapter
from .schema import AnalysisResponse, CanonicalSignal, Coverage, Finding, ModelInfo

app = FastAPI(title="Spandan ECG analysis", version="0.1.0")
adapter = default_adapter()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model": f"{adapter.name}@{adapter.version}"}


@app.post("/analyse", response_model=AnalysisResponse)
def analyse(signal: CanonicalSignal) -> AnalysisResponse:
    result = measure(signal)
    model = adapter.analyze(signal, result)

    findings = [
        Finding(
            code=finding.code,
            label=finding.label,
            confidence=finding.confidence,
            leadRefs=finding.lead_refs,
            evidence=finding.evidence,
        )
        for finding in model.findings
    ]

    return AnalysisResponse(
        status=result.status,
        measurements=result.measurements,
        axes=result.axes,
        stByLead=result.st_by_lead,
        findings=findings,
        confidence=model.confidence,
        coverage=Coverage(
            leadCount=len(signal.leads),
            analysedLeads=signal.leads,
            beats=result.beats,
            durationSeconds=signal.durationSeconds,
            samplingRateHz=signal.samplingRateHz,
            modelCoverage=model.coverage,
        ),
        model=ModelInfo(name=adapter.name, version=adapter.version),
        reasons=result.reasons,
    )
