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


def _has_temperatures(data: dict[str, Any]) -> bool:
    return any(row.get("datatype") in ("TMAX", "TMIN") for row in data.get("results") or [])


@router.get("/weather")
async def weather(
    lat: Lat, lon: Lon, start: DateStr, end: DateStr, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Daily max/min temperature + precipitation for a range.

    NCEI GHCND (nearest station) when a token is configured; Open-Meteo
    ERA5 otherwise, or when that station has no temperatures for the range
    (many GHCND stations are volunteer rain gauges).
    """
    station_response: dict[str, Any] | None = None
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
                station_response = envelope(result, "ncei", station=results[0].get("name"))
                if _has_temperatures(result.data):
                    return station_response
        except UpstreamError:
            pass  # fall through to the archive fallback
    try:
        result = await state.open_meteo_archive.daily(lat, lon, start, end)
    except UpstreamError:
        if station_response is None:
            raise
        return station_response  # whatever the station had beats an error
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


@router.get("/this-day")
async def this_day(
    lat: Lat,
    lon: Lon,
    state: Annotated[AppState, Depends(get_state)],
    years: Annotated[int, Query(ge=1, le=10)] = 5,
) -> dict[str, Any]:
    """Today's date in each of the prior N years ("this day in prior years").

    One archive request per year; each is cached 24 h, so steady-state cost
    is zero within a day.
    """
    from datetime import UTC, datetime

    today = datetime.now(UTC).date()
    rows: list[dict[str, Any]] = []
    stale = False
    for offset in range(1, years + 1):
        year = today.year - offset
        date = f"{year:04d}-{today.month:02d}-{today.day:02d}"
        try:
            result = await state.open_meteo_archive.daily(lat, lon, date, date)
        except UpstreamError:
            continue
        daily = result.data.get("daily", {})
        stale = stale or result.stale
        rows.append(
            {
                "date": date,
                "tmax_c": (daily.get("temperature_2m_max") or [None])[0],
                "tmin_c": (daily.get("temperature_2m_min") or [None])[0],
                "precip_mm": (daily.get("precipitation_sum") or [None])[0],
            }
        )
    return {
        "data": rows,
        "meta": {"source": "open-meteo", "stale": stale, "from_cache": True, "cached_at": None},
    }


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
