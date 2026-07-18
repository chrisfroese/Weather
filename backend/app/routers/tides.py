"""Tides and coastal water-level routes.

Upstream data source: NOAA CO-OPS Tides & Currents API + MDAPI station
metadata, https://api.tidesandcurrents.noaa.gov/api/prod/
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query

from app.deps import AppState, get_state
from app.lightning import haversine_km
from app.routers.util import envelope
from app.upstream.base import FetchResult

router = APIRouter(prefix="/tides", tags=["tides"])

MAX_STATION_KM = 300.0


@router.get("/nearest")
async def nearest(
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    state: Annotated[AppState, Depends(get_state)],
) -> dict[str, Any]:
    """Nearest CO-OPS water-level station within 300 km, or 404 (inland)."""
    stations = await state.coops.stations()
    best: dict[str, Any] | None = None
    best_km = MAX_STATION_KM
    for station in stations.data.get("stations", []):
        s_lat, s_lon = station.get("lat"), station.get("lng")
        if s_lat is None or s_lon is None:
            continue
        distance = haversine_km(lat, lon, float(s_lat), float(s_lon))
        if distance < best_km:
            best_km = distance
            best = station
    if best is None:
        raise HTTPException(status_code=404, detail="No tide station within 300 km.")
    result = FetchResult(
        {
            "id": best.get("id"),
            "name": best.get("name"),
            "state": best.get("state"),
            "lat": best.get("lat"),
            "lon": best.get("lng"),
            "distance_km": round(best_km, 1),
        },
        stations.cached_at,
        stations.stale,
        stations.from_cache,
    )
    return envelope(result, "coops")


@router.get("/stations")
async def stations(state: Annotated[AppState, Depends(get_state)]) -> dict[str, Any]:
    """All CO-OPS water-level stations (map layer; cached 7 days)."""
    result = await state.coops.stations()
    slim = [
        {
            "id": s.get("id"),
            "name": s.get("name"),
            "state": s.get("state"),
            "lat": s.get("lat"),
            "lon": s.get("lng"),
        }
        for s in result.data.get("stations", [])
        if s.get("lat") is not None
    ]
    return envelope(FetchResult(slim, result.cached_at, result.stale, result.from_cache), "coops")


@router.get("/predictions")
async def predictions(
    station: Annotated[str, Query(min_length=7, max_length=7, pattern=r"^\d+$")],
    state: Annotated[AppState, Depends(get_state)],
    days: Annotated[int, Query(ge=1, le=7)] = 2,
    interval: Annotated[str, Query(pattern=r"^(hilo|h)$")] = "hilo",
) -> dict[str, Any]:
    today = datetime.now(UTC).date()
    begin = today.strftime("%Y%m%d")
    end = (today + timedelta(days=days)).strftime("%Y%m%d")
    result = await state.coops.predictions(station, begin, end, interval)
    return envelope(result, "coops", station=station)
