"""API keys must never reach clients or logs (keys travel in upstream URLs)."""

import io
import json
import logging
from collections.abc import Iterator

import httpx
import pytest
from fastapi.testclient import TestClient

from app.cache import MemoryCache
from app.config import Settings
from app.db import SensorSource
from app.main import app
from app.obs import setup_logging
from app.ratelimit import RateLimiter
from app.sensor_poller import poll_sensor
from app.upstream.airnow import AirNowClient
from app.upstream.base import UpstreamClient, UpstreamError
from app.upstream.firms import FIRMSClient

KEY = "s3cr3t/key+1"  # characters that get percent-encoded in a query string
ENCODED = "s3cr3t%2Fkey%2B1"
SETTINGS = Settings(airnow_api_key=KEY, firms_map_key=KEY)


def failing_http(exc: type[httpx.TransportError] | None = None) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        if exc is not None:
            raise exc(f"failed for {request.url}")
        return httpx.Response(410)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def assert_clean(text: str) -> None:
    assert KEY not in text
    assert ENCODED not in text


@pytest.fixture
def log_output() -> Iterator[io.StringIO]:
    """Capture what the app's real logging setup writes, at its most verbose."""
    root = logging.getLogger()
    handlers, level = root.handlers, root.level
    stream = io.StringIO()
    setup_logging("DEBUG", secrets=SETTINGS.secret_values())
    handler = root.handlers[0]
    assert isinstance(handler, logging.StreamHandler)
    handler.setStream(stream)
    yield stream
    root.handlers = handlers
    root.setLevel(level)


async def call(client: UpstreamClient) -> None:
    if isinstance(client, AirNowClient):
        await client.current_observations(29.7, -98.1)
    else:
        assert isinstance(client, FIRMSClient)
        await client.hotspots(-99, 29, -98, 30)


@pytest.mark.anyio
@pytest.mark.parametrize("client_type", [AirNowClient, FIRMSClient])
@pytest.mark.parametrize("exc", [None, httpx.ConnectError])
async def test_upstream_failure_hides_key(
    client_type: type[UpstreamClient],
    exc: type[httpx.TransportError] | None,
    log_output: io.StringIO,
) -> None:
    client = client_type(failing_http(exc), MemoryCache(), RateLimiter(rules={}), SETTINGS)
    with pytest.raises(UpstreamError) as info:
        await call(client)
    assert_clean(str(info.value))
    assert ("HTTP 410" if exc is None else "ConnectError") in str(info.value)

    logging.getLogger("test").error("unhandled", exc_info=info.value)
    logged = log_output.getvalue()
    assert "upstream_request" in logged
    assert_clean(logged)


def test_log_redaction_covers_messages_and_extras(log_output: io.StringIO) -> None:
    logging.getLogger("test").info("url ?k=%s", KEY, extra={"url": f"https://x.test/{ENCODED}"})
    payload = json.loads(log_output.getvalue())
    assert payload["event"] == "url ?k=[redacted]"
    assert payload["url"] == "https://x.test/[redacted]"


@pytest.mark.anyio
@pytest.mark.parametrize("exc", [None, httpx.ConnectError])
async def test_sensor_error_hides_endpoint(exc: type[httpx.TransportError] | None) -> None:
    sensor = SensorSource(
        name="s",
        protocol="http_json",
        endpoint_url=f"http://sensor.test/api?token={KEY}",
        field_mapping_json="{}",
    )
    _, error = await poll_sensor(sensor, failing_http(exc), SETTINGS)
    assert error is not None
    assert "sensor.test" not in error
    assert_clean(error)


def test_public_sensor_list_omits_endpoint_url() -> None:
    auth = ("admin", "test-admin-pass")
    payload = {
        "name": "leaky",
        "sensor_type": "temperature",
        "lat": 1,
        "lon": 1,
        "endpoint_url": f"http://127.0.0.1:9/api?token={KEY}",
        "protocol": "http_json",
    }
    with TestClient(app) as client:
        created = client.post("/admin/sensors", json=payload, auth=auth)
        assert created.status_code == 201, created.text
        public = client.get("/sensors")
        admin = client.get("/admin/sensors", auth=auth)
        client.delete(f"/admin/sensors/{created.json()['id']}", auth=auth)
    assert "leaky" in public.text
    assert "endpoint_url" not in public.text
    assert_clean(public.text)
    assert "endpoint_url" in admin.text  # admins still need it to edit
