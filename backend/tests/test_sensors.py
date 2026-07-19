"""Tests for sensor admin CRUD, secret encryption, field mapping, and the
polling logic — required from day one per project rules."""

import base64
import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.crypto import SecretsUnavailable, decrypt_json, encrypt_json
from app.db import SensorSource
from app.main import app
from app.sensor_poller import auth_headers, parse_prometheus, poll_sensor, resolve_path

AUTH = ("admin", "test-admin-pass")


def sensor_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "name": overrides.pop("name", "roof-temp"),
        "sensor_type": "temperature",
        "lat": 38.98,
        "lon": -76.94,
        "endpoint_url": "http://192.168.1.50/api/status",
        "protocol": "http_json",
        "poll_interval_seconds": 30,
        "field_mapping": {"temperature": "data.temp_c"},
        "active": True,
    }
    payload.update(overrides)
    return payload


# ---- crypto ---------------------------------------------------------------


def test_encrypt_decrypt_roundtrip() -> None:
    key = get_settings().sensor_secret_key
    token = encrypt_json({"type": "bearer", "token": "s3cret"}, key)
    assert "s3cret" not in token
    assert decrypt_json(token, key) == {"type": "bearer", "token": "s3cret"}


def test_missing_key_raises() -> None:
    with pytest.raises(SecretsUnavailable):
        encrypt_json({"a": 1}, "")


# ---- field mapping --------------------------------------------------------


def test_resolve_path_nested_and_arrays() -> None:
    data = {"data": {"readings": [{"temp": 21.5}, {"temp": 22.0}]}}
    assert resolve_path(data, "data.readings.1.temp") == 22.0
    assert resolve_path(data, "data.missing") is None
    assert resolve_path(data, "data.readings.9.temp") is None


def test_parse_prometheus() -> None:
    text = '# HELP temp\ntemp_celsius{sensor="roof"} 21.5\nhumidity_pct 55\nbad line here\n'
    metrics = parse_prometheus(text)
    assert metrics["temp_celsius"] == 21.5
    assert metrics["humidity_pct"] == 55


def test_auth_headers_variants() -> None:
    assert auth_headers({"type": "bearer", "token": "t"}) == {"Authorization": "Bearer t"}
    basic = auth_headers({"type": "basic", "username": "u", "password": "p"})
    assert basic["Authorization"] == f"Basic {base64.b64encode(b'u:p').decode()}"
    assert auth_headers({"type": "header", "name": "X-Key", "value": "v"}) == {"X-Key": "v"}
    assert auth_headers(None) == {}


# ---- CRUD -----------------------------------------------------------------


def test_crud_lifecycle_and_secret_handling() -> None:
    with TestClient(app) as client:
        # unauthenticated -> 401
        assert client.get("/admin/sensors").status_code == 401
        assert client.get("/admin/sensors", auth=("admin", "wrong")).status_code == 401

        # create with secret
        created = client.post(
            "/admin/sensors",
            json=sensor_payload(auth_config={"type": "bearer", "token": "hush"}),
            auth=AUTH,
        )
        assert created.status_code == 201
        body = created.json()
        sensor_id = body["id"]
        assert body["has_auth"] is True
        assert "hush" not in created.text, "secrets must never be returned"

        # list
        listed = client.get("/admin/sensors", auth=AUTH).json()
        assert any(s["id"] == sensor_id for s in listed)

        # update (rename + clear secret with {})
        updated = client.put(
            f"/admin/sensors/{sensor_id}",
            json=sensor_payload(name="roof-temp-2", auth_config={}),
            auth=AUTH,
        )
        assert updated.status_code == 200
        assert updated.json()["name"] == "roof-temp-2"
        assert updated.json()["has_auth"] is False

        # public endpoint exposes active sensors without secrets
        public = client.get("/sensors")
        assert public.status_code == 200
        assert any(s["id"] == sensor_id for s in public.json())
        assert "auth" not in json.dumps(public.json()) or "has_auth" in json.dumps(public.json())

        # delete
        assert client.delete(f"/admin/sensors/{sensor_id}", auth=AUTH).status_code == 204
        assert client.delete(f"/admin/sensors/{sensor_id}", auth=AUTH).status_code == 404


def test_validation_rejects_bad_payload() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/admin/sensors",
            json=sensor_payload(protocol="carrier-pigeon"),
            auth=AUTH,
        )
        assert response.status_code == 422


# ---- poller ---------------------------------------------------------------


def make_sensor(**overrides: Any) -> SensorSource:
    defaults: dict[str, Any] = {
        "name": "s",
        "sensor_type": "temperature",
        "lat": 0.0,
        "lon": 0.0,
        "endpoint_url": "http://sensor.test/status",
        "protocol": "http_json",
        "field_mapping_json": json.dumps({"temperature": "data.temp_c"}),
    }
    defaults.update(overrides)
    return SensorSource(**defaults)


@pytest.mark.anyio
async def test_poll_http_json_maps_fields() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"data": {"temp_c": 21.7}})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    reading, error = await poll_sensor(make_sensor(), http, get_settings())
    assert error is None
    assert reading is not None and reading["temperature"] == 21.7
    assert "_ts" in reading


@pytest.mark.anyio
async def test_poll_sends_decrypted_auth_header() -> None:
    seen: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.update(dict(request.headers))
        return httpx.Response(200, json={"data": {"temp_c": 1}})

    settings = get_settings()
    sensor = make_sensor(
        auth_config_encrypted=encrypt_json(
            {"type": "bearer", "token": "tok123"}, settings.sensor_secret_key
        )
    )
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    _, error = await poll_sensor(sensor, http, settings)
    assert error is None
    assert seen.get("authorization") == "Bearer tok123"


@pytest.mark.anyio
async def test_poll_prometheus_protocol() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="temp_celsius 19.5\n")

    sensor = make_sensor(
        protocol="prometheus", field_mapping_json=json.dumps({"temperature": "temp_celsius"})
    )
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    reading, error = await poll_sensor(sensor, http, get_settings())
    assert error is None
    assert reading is not None and reading["temperature"] == 19.5


@pytest.mark.anyio
async def test_poll_unimplemented_protocol_reports_error() -> None:
    sensor = make_sensor(protocol="mqtt")
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200)))
    reading, error = await poll_sensor(sensor, http, get_settings())
    assert reading is None
    assert error is not None and "not implemented" in error


@pytest.mark.anyio
async def test_poll_endpoint_failure_reports_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500)

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    reading, error = await poll_sensor(make_sensor(), http, get_settings())
    assert reading is None
    assert error is not None and "request failed" in error
