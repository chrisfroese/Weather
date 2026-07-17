"""Tests for the health-check endpoint."""

from fastapi.testclient import TestClient

from app.main import app


def test_healthz() -> None:
    with TestClient(app) as client:
        response = client.get("/healthz")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["cache_backend"] in {"redis", "memory"}
    assert set(body["keys_configured"]) == {
        "ncei",
        "airnow",
        "firms",
        "aqs",
        "nws_user_agent_email",
    }
