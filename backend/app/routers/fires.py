"""Active fire routes.

Upstream data sources: NASA FIRMS satellite hotspots (VIIRS, key
required), NIFC WFIGS current incidents (public ArcGIS), and NWS alerts
for Red Flag Warnings / Fire Weather Watches.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope
from app.upstream.base import FetchResult

router = APIRouter(prefix="/fires", tags=["fires"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lon = Annotated[float, Query(ge=-180, le=180)]
FIRE_EVENTS = "Red Flag Warning,Fire Weather Watch"


@router.get("/hotspots")
async def hotspots(
    state: Annotated[AppState, Depends(get_state)],
    west: Annotated[float, Query(ge=-180, le=180)],
    south: Annotated[float, Query(ge=-90, le=90)],
    east: Annotated[float, Query(ge=-180, le=180)],
    north: Annotated[float, Query(ge=-90, le=90)],
    days: Annotated[int, Query(ge=1, le=7)] = 1,
) -> dict[str, Any]:
    """FIRMS VIIRS hotspot detections in a bounding box."""
    result = await state.firms.hotspots(west, south, east, north, day_range=days)
    return envelope(result, "firms")


@router.get("/incidents")
async def incidents(
    state: Annotated[AppState, Depends(get_state)],
    west: Annotated[float, Query(ge=-180, le=180)],
    south: Annotated[float, Query(ge=-90, le=90)],
    east: Annotated[float, Query(ge=-180, le=180)],
    north: Annotated[float, Query(ge=-90, le=90)],
) -> dict[str, Any]:
    """NIFC current wildland fire incidents in a bounding box."""
    result = await state.nifc.current_incidents(west, south, east, north)
    slim = [
        {
            "name": f.get("attributes", {}).get("IncidentName"),
            "type": f.get("attributes", {}).get("IncidentTypeCategory"),
            "percent_contained": f.get("attributes", {}).get("PercentContained"),
            "acres": f.get("attributes", {}).get("DiscoveryAcres"),
            "discovered": f.get("attributes", {}).get("FireDiscoveryDateTime"),
            "state": f.get("attributes", {}).get("POOState"),
            "lat": f.get("geometry", {}).get("y"),
            "lon": f.get("geometry", {}).get("x"),
        }
        for f in result.data.get("features", [])
    ]
    return envelope(FetchResult(slim, result.cached_at, result.stale, result.from_cache), "nifc")


@router.get("/alerts")
async def fire_alerts(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Red Flag Warnings and Fire Weather Watches covering the point."""
    result = await state.nws.alerts_active(point=(lat, lon), event=FIRE_EVENTS)
    return envelope(result, "nws")
