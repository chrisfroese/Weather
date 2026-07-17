"""Current conditions and forecast routes.

Upstream data sources: NWS api.weather.gov (primary, U.S.);
Open-Meteo (fallback and international coverage) — see app/upstream/.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope
from app.upstream.base import UpstreamError

router = APIRouter(prefix="/weather", tags=["weather"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lon = Annotated[float, Query(ge=-180, le=180)]

OPEN_METEO_CURRENT = [
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "weather_code",
    "wind_speed_10m",
    "wind_direction_10m",
    "surface_pressure",
]
OPEN_METEO_DAILY = [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_probability_max",
    "wind_speed_10m_max",
]


async def _nws_grid(state: AppState, lat: float, lon: float) -> dict[str, Any]:
    points = await state.nws.points(lat, lon)
    props: dict[str, Any] = points.data["properties"]
    return props


@router.get("/current")
async def current(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Latest observation from the nearest NWS station; Open-Meteo fallback."""
    try:
        grid = await _nws_grid(state, lat, lon)
        stations = await state.nws.stations(grid["gridId"], grid["gridX"], grid["gridY"])
        features: list[dict[str, Any]] = stations.data["features"]
        if not features:
            raise UpstreamError("nws", "no observation stations for gridpoint")
        station = features[0]["properties"]
        obs = await state.nws.latest_observation(station["stationIdentifier"])
        return envelope(obs, "nws", station=station.get("name"))
    except (UpstreamError, KeyError, IndexError):
        result = await state.open_meteo.forecast(lat, lon, current=OPEN_METEO_CURRENT)
        return envelope(result, "open-meteo")


@router.get("/forecast")
async def forecast(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """7-day forecast periods from NWS; Open-Meteo daily fallback."""
    try:
        grid = await _nws_grid(state, lat, lon)
        result = await state.nws.forecast(grid["gridId"], grid["gridX"], grid["gridY"])
        return envelope(result, "nws")
    except (UpstreamError, KeyError):
        result = await state.open_meteo.forecast(lat, lon, daily=OPEN_METEO_DAILY)
        return envelope(result, "open-meteo")


@router.get("/forecast/hourly")
async def forecast_hourly(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    try:
        grid = await _nws_grid(state, lat, lon)
        result = await state.nws.forecast_hourly(grid["gridId"], grid["gridX"], grid["gridY"])
        return envelope(result, "nws")
    except (UpstreamError, KeyError):
        result = await state.open_meteo.forecast(
            lat, lon, hourly=["temperature_2m", "precipitation_probability", "weather_code"]
        )
        return envelope(result, "open-meteo")
