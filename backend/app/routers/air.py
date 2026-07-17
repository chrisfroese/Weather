"""Air quality routes.

Upstream data sources: EPA AirNow (primary real-time AQI; station
observations near a point) with Open-Meteo air-quality (CAMS-derived) as
fallback when no AirNow key is configured or AirNow is down. AirNow values
are preliminary; verified history comes from EPA AQS in the historical view.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope
from app.upstream.base import UpstreamError

router = APIRouter(prefix="/air", tags=["air"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lon = Annotated[float, Query(ge=-180, le=180)]


@router.get("/current")
async def current(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    try:
        result = await state.airnow.current_observations(lat, lon)
        return envelope(result, "airnow")
    except UpstreamError:
        result = await state.open_meteo_air.current(lat, lon)
        return envelope(result, "open-meteo")


@router.get("/forecast")
async def forecast(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    result = await state.airnow.forecast(lat, lon)
    return envelope(result, "airnow")
