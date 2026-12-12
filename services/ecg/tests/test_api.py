from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from tests.fixtures import flatline_signal, synthetic_signal

client = TestClient(app)


def test_health() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_analyse_returns_measurements_and_no_findings() -> None:
    response = client.post("/analyse", json=synthetic_signal(72))
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "analysed"
    assert body["model"] == {"name": "stub", "version": "0.1.0"}
    assert body["findings"] == []
    assert body["confidence"] == 0.0
    assert body["coverage"]["leadCount"] == 12
    codes = {item["code"] for item in body["measurements"]}
    assert {"hr", "rr", "qrs", "qt", "qtc_bazett", "qtc_fridericia"} <= codes
    assert set(body["stByLead"]) == set(body["coverage"]["analysedLeads"])


def test_flatline_returns_cannot_assess() -> None:
    response = client.post("/analyse", json=flatline_signal())
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "cannot_assess"
    assert body["reasons"] == ["flatline"]
    assert body["findings"] == []


def test_mismatched_lead_count_is_rejected() -> None:
    payload = synthetic_signal(60)
    payload["samples"] = payload["samples"][:2]
    response = client.post("/analyse", json=payload)
    assert response.status_code == 422


def test_unsupported_units_are_rejected() -> None:
    payload = synthetic_signal(60)
    payload["units"] = "uV"
    response = client.post("/analyse", json=payload)
    assert response.status_code == 422
