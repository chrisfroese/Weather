"""Historical data routes for the comparison view.

Upstream data sources, per spec priority:
- Weather/climate: NCEI CDO v2 (GHCND daily summaries + NORMAL_DLY
  normals; free token) with Open-Meteo ERA5 archive as keyless fallback.
- Streamflow: USGS NWIS daily values.
- Tides: NOAA CO-OPS verified water levels.
- Air quality: EPA AQS (verified; separate registration).
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope
from app.upstream.base import UpstreamError

router = APIRouter(prefix="/history", tags=["history"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lon = Annotated[float, Query(ge=-180, le=180)]
DateStr = Annotated[str, Query(pattern=r"^\d{4}-\d{2}-\d{2}$")]


@router.get("/weather")
async def weather(
    lat: Lat, lon: Lon, start: DateStr, end: DateStr, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Daily max/min temperature + precipitation for a range.

    NCEI GHCND (nearest station) when a token is configured; Open-Meteo
    ERA5 otherwise.
    """
    if state.settings.ncei_cdo_token:
        try:
            stations = await state.ncei.stations(
                extent=(lat - 0.5, lon - 0.5, lat + 0.5, lon + 0.5), limit=5
            )
            results = stations.data.get("results", [])
            if results:
                station_id = str(results[0]["id"])
                result = await state.ncei.data(
                    "GHCND",
                    start,
                    end,
                    station_id=station_id,
                    datatype_ids=["TMAX", "TMIN", "PRCP"],
                )
                return envelope(result, "ncei", station=results[0].get("name"))
        except UpstreamError:
            pass  # fall through to the archive fallback
    result = await state.open_meteo_archive.daily(lat, lon, start, end)
    return envelope(result, "open-meteo")


@router.get("/normals")
async def normals(
    lat: Lat, lon: Lon, start: DateStr, end: DateStr, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Long-term daily normals (NCEI NORMAL_DLY; requires NCEI token)."""
    stations = await state.ncei.stations(
        extent=(lat - 0.5, lon - 0.5, lat + 0.5, lon + 0.5), limit=5
    )
    results = stations.data.get("results", [])
    if not results:
        return {"data": {"results": []}, "meta": {**stations.meta, "source": "ncei"}}
    result = await state.ncei.normals(str(results[0]["id"]), start, end)
    return envelope(result, "ncei", station=results[0].get("name"))


@router.get("/streamflow")
async def streamflow(
    site: Annotated[str, Query(min_length=8, max_length=15, pattern=r"^\d+$")],
    start: DateStr,
    end: DateStr,
    state: Annotated[AppState, Depends(get_state)],
) -> dict[str, Any]:
    """Historical daily mean discharge (USGS NWIS dv)."""
    result = await state.usgs_water.daily_values([site], start, end)
    return envelope(result, "usgs-water")


@router.get("/tides")
async def tides(
    station: Annotated[str, Query(min_length=7, max_length=7, pattern=r"^\d+$")],
    start: DateStr,
    end: DateStr,
    state: Annotated[AppState, Depends(get_state)],
) -> dict[str, Any]:
    """Verified historical water levels (CO-OPS)."""
    result = await state.coops.water_level_range(
        station, start.replace("-", ""), end.replace("-", "")
    )
    return envelope(result, "coops", station=station)


@router.get("/air")
async def air(
    lat: Lat, lon: Lon, start: DateStr, end: DateStr, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Verified historical air quality (EPA AQS; requires AQS_EMAIL/AQS_KEY).

    PM2.5 (88101) and ozone (44201) daily summaries in a box around the point.
    """
    result = await state.aqs.daily_data_by_box(
        ["88101", "44201"],
        start.replace("-", ""),
        end.replace("-", ""),
        lat - 0.5,
        lat + 0.5,
        lon - 0.5,
        lon + 0.5,
    )
    return envelope(result, "aqs")
