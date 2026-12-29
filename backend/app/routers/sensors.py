"""Local sensor source configuration (admin CRUD) and public sensor data.

Upstream data source: the user's own sensor endpoints (HTTP-JSON,
Prometheus, etc.), polled by app/sensor_poller.py. Secrets in auth_config
are encrypted at rest and never returned by any endpoint.
"""

from __future__ import annotations

import json
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.adminauth import require_admin
from app.config import get_settings
from app.crypto import SecretsUnavailable, encrypt_json
from app.db import SensorSource
from app.deps import AppState, get_state

admin_router = APIRouter(
    prefix="/admin/sensors", tags=["sensors-admin"], dependencies=[Depends(require_admin)]
)
public_router = APIRouter(prefix="/sensors", tags=["sensors"])

SensorType = Literal["temperature", "humidity", "wind", "rain_gauge", "custom"]
Protocol = Literal["http_json", "mqtt", "influxdb", "prometheus", "custom"]


class SensorIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    sensor_type: SensorType
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    endpoint_url: str = Field(min_length=1, max_length=500)
    protocol: Protocol
    poll_interval_seconds: int = Field(default=60, ge=5, le=86_400)
    auth_config: dict[str, Any] | None = None
    field_mapping: dict[str, str] = Field(default_factory=dict)
    active: bool = True


class PublicSensorOut(BaseModel):
    """Sensor fields safe to serve without auth."""

    id: int
    name: str
    sensor_type: str
    lat: float
    lon: float
    protocol: str
    poll_interval_seconds: int
    has_auth: bool
    field_mapping: dict[str, str]
    active: bool
    last_reading: dict[str, Any] | None
    last_polled_at: float | None
    last_error: str | None


class SensorOut(PublicSensorOut):
    """Admin view: adds the endpoint URL, which may embed credentials."""

    endpoint_url: str


def _to_out(sensor: SensorSource) -> SensorOut:
    return SensorOut(
        id=sensor.id,
        name=sensor.name,
        sensor_type=sensor.sensor_type,
        lat=sensor.lat,
        lon=sensor.lon,
        endpoint_url=sensor.endpoint_url,
        protocol=sensor.protocol,
        poll_interval_seconds=sensor.poll_interval_seconds,
        has_auth=sensor.auth_config_encrypted is not None,
        field_mapping=json.loads(sensor.field_mapping_json or "{}"),
        active=sensor.active,
        last_reading=json.loads(sensor.last_reading_json) if sensor.last_reading_json else None,
        last_polled_at=sensor.last_polled_at,
        last_error=sensor.last_error,
    )


def _apply(sensor: SensorSource, payload: SensorIn) -> None:
    sensor.name = payload.name
    sensor.sensor_type = payload.sensor_type
    sensor.lat = payload.lat
    sensor.lon = payload.lon
    sensor.endpoint_url = payload.endpoint_url
    sensor.protocol = payload.protocol
    sensor.poll_interval_seconds = payload.poll_interval_seconds
    sensor.field_mapping_json = json.dumps(payload.field_mapping)
    sensor.active = payload.active
    if payload.auth_config is not None:
        try:
            sensor.auth_config_encrypted = encrypt_json(
                payload.auth_config, get_settings().sensor_secret_key
            )
        except SecretsUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc


@admin_router.get("")
async def list_sensors(state: Annotated[AppState, Depends(get_state)]) -> list[SensorOut]:
    async with state.sessions() as session:
        rows = (await session.execute(select(SensorSource))).scalars().all()
    return [_to_out(s) for s in rows]


@admin_router.post("", status_code=201)
async def create_sensor(
    payload: SensorIn, state: Annotated[AppState, Depends(get_state)]
) -> SensorOut:
    sensor = SensorSource(
        name=payload.name,
        sensor_type=payload.sensor_type,
        lat=payload.lat,
        lon=payload.lon,
        endpoint_url=payload.endpoint_url,
        protocol=payload.protocol,
    )
    _apply(sensor, payload)
    async with state.sessions() as session:
        session.add(sensor)
        await session.commit()
        await session.refresh(sensor)
    return _to_out(sensor)


@admin_router.put("/{sensor_id}")
async def update_sensor(
    sensor_id: int, payload: SensorIn, state: Annotated[AppState, Depends(get_state)]
) -> SensorOut:
    async with state.sessions() as session:
        sensor = await session.get(SensorSource, sensor_id)
        if sensor is None:
            raise HTTPException(status_code=404, detail="Sensor not found")
        # clearing auth: send auth_config: {} — an empty dict removes it
        if payload.auth_config is not None and payload.auth_config == {}:
            sensor.auth_config_encrypted = None
            payload = payload.model_copy(update={"auth_config": None})
        _apply(sensor, payload)
        await session.commit()
        await session.refresh(sensor)
    return _to_out(sensor)


@admin_router.delete("/{sensor_id}", status_code=204)
async def delete_sensor(sensor_id: int, state: Annotated[AppState, Depends(get_state)]) -> None:
    async with state.sessions() as session:
        sensor = await session.get(SensorSource, sensor_id)
        if sensor is None:
            raise HTTPException(status_code=404, detail="Sensor not found")
        await session.delete(sensor)
        await session.commit()


@public_router.get("")
async def active_sensors(
    state: Annotated[AppState, Depends(get_state)],
) -> list[PublicSensorOut]:
    """Active sensors with latest readings (map layer + widget source)."""
    async with state.sessions() as session:
        rows = (
            (await session.execute(select(SensorSource).where(SensorSource.active))).scalars().all()
        )
    return [PublicSensorOut(**_to_out(s).model_dump(exclude={"endpoint_url"})) for s in rows]
