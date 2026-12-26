"""Background poller for configured local sensors.

Upstream data source: the user's own sensor endpoints. v1 implements the
HTTP-JSON protocol (JSON body + dot-path field mapping) and Prometheus
text exposition (mapping values are metric names); MQTT/InfluxDB/custom
are stored by the admin but skipped at poll time with a clear last_error
until a later version implements them.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.config import Settings
from app.crypto import SecretsUnavailable, decrypt_json
from app.db import SensorSource
from app.obs import describe_http_error

logger = logging.getLogger("sensors")

TICK_SECONDS = 10


def resolve_path(data: Any, path: str) -> Any:
    """Resolve a dot path like "data.readings.0.temp" into a JSON value."""
    current = data
    for part in path.split("."):
        if isinstance(current, dict):
            current = current.get(part)
        elif isinstance(current, list):
            try:
                current = current[int(part)]
            except (ValueError, IndexError):
                return None
        else:
            return None
    return current


def parse_prometheus(text: str) -> dict[str, float]:
    """Metric name -> value for simple exposition lines (labels ignored)."""
    metrics: dict[str, float] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.rsplit(" ", 1)
        if len(parts) != 2:
            continue
        name = parts[0].split("{")[0].strip()
        try:
            metrics[name] = float(parts[1])
        except ValueError:
            continue
    return metrics


def auth_headers(auth: dict[str, Any] | None) -> dict[str, str]:
    """auth_config -> request headers.

    Supported: {"type": "bearer", "token": ...}, {"type": "basic",
    "username": ..., "password": ...}, {"type": "header", "name": ...,
    "value": ...}.
    """
    if not auth:
        return {}
    kind = auth.get("type")
    if kind == "bearer":
        return {"Authorization": f"Bearer {auth.get('token', '')}"}
    if kind == "basic":
        import base64

        raw = f"{auth.get('username', '')}:{auth.get('password', '')}".encode()
        return {"Authorization": f"Basic {base64.b64encode(raw).decode()}"}
    if kind == "header":
        return {str(auth.get("name", "X-Api-Key")): str(auth.get("value", ""))}
    return {}


async def poll_sensor(
    sensor: SensorSource, http: httpx.AsyncClient, settings: Settings
) -> tuple[dict[str, Any] | None, str | None]:
    """Poll one sensor; returns (reading, error). Exactly one is non-None."""
    mapping: dict[str, str] = json.loads(sensor.field_mapping_json or "{}")
    auth: dict[str, Any] | None = None
    if sensor.auth_config_encrypted:
        try:
            auth = decrypt_json(sensor.auth_config_encrypted, settings.sensor_secret_key)
        except SecretsUnavailable as exc:
            return None, str(exc)

    if sensor.protocol not in ("http_json", "prometheus"):
        return (
            None,
            f"protocol '{sensor.protocol}' is not implemented yet (v1: http_json, prometheus)",
        )

    try:
        response = await http.get(sensor.endpoint_url, headers=auth_headers(auth), timeout=15.0)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        return None, f"request failed: {describe_http_error(exc)}"

    reading: dict[str, Any] = {}
    if sensor.protocol == "http_json":
        try:
            body = response.json()
        except ValueError:
            return None, "endpoint did not return JSON"
        for field, path in mapping.items():
            reading[field] = resolve_path(body, path)
    else:  # prometheus
        metrics = parse_prometheus(response.text)
        for field, metric_name in mapping.items():
            reading[field] = metrics.get(metric_name)

    reading["_ts"] = time.time()
    return reading, None


class SensorPoller:
    def __init__(
        self,
        sessions: async_sessionmaker,  # type: ignore[type-arg]
        http: httpx.AsyncClient,
        settings: Settings,
    ) -> None:
        self._sessions = sessions
        self._http = http
        self._settings = settings

    async def run(self) -> None:
        while True:
            try:
                await self.tick()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.warning("sensor_tick_failed", exc_info=True)
            await asyncio.sleep(TICK_SECONDS)

    async def tick(self) -> None:
        now = time.time()
        async with self._sessions() as session:
            sensors = (
                (await session.execute(select(SensorSource).where(SensorSource.active)))
                .scalars()
                .all()
            )
            for sensor in sensors:
                due_at = (sensor.last_polled_at or 0) + sensor.poll_interval_seconds
                if now < due_at:
                    continue
                reading, error = await poll_sensor(sensor, self._http, self._settings)
                sensor.last_polled_at = now
                sensor.last_error = error
                if reading is not None:
                    sensor.last_reading_json = json.dumps(reading)
                logger.info(
                    "sensor_poll",
                    extra={
                        "sensor": sensor.name,
                        "ok": error is None,
                        "error": error,
                    },
                )
            await session.commit()
