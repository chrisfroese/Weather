"""Rivers and streamflow routes.

Upstream data sources: USGS Water Services NWIS instantaneous values
(observations) merged with NOAA National Water Prediction Service gauges
(official flood categories + forecasts). Note: the spec's "color by
percentile" needs the separate USGS statistics service (one call per
site); v1 colors gages by NWPS flood category instead, which is the
operationally meaningful signal — revisit if percentile shading is wanted.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope
from app.upstream.base import FetchResult, UpstreamError

router = APIRouter(prefix="/water", tags=["water"])


def parse_usgs_iv(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Flatten a USGS NWIS `iv` response into one record per site."""
    sites: dict[str, dict[str, Any]] = {}
    for series in payload.get("value", {}).get("timeSeries", []):
        source = series.get("sourceInfo", {})
        code_list = source.get("siteCode", [{}])
        site_id = str(code_list[0].get("value", "")) if code_list else ""
        if not site_id:
            continue
        location = source.get("geoLocation", {}).get("geogLocation", {})
        site = sites.setdefault(
            site_id,
            {
                "site_id": site_id,
                "name": source.get("siteName"),
                "lat": location.get("latitude"),
                "lon": location.get("longitude"),
                "values": {},
            },
        )
        variable_codes = series.get("variable", {}).get("variableCode", [{}])
        param = str(variable_codes[0].get("value", "")) if variable_codes else ""
        points = (series.get("values") or [{}])[0].get("value") or []
        if points:
            latest = points[-1]
            site["values"][param] = {
                "value": latest.get("value"),
                "time": latest.get("dateTime"),
            }
    return list(sites.values())


def merge_nwps_status(sites: list[dict[str, Any]], payload: dict[str, Any]) -> None:
    """Attach NWPS lid + flood category to USGS sites, in place.

    The NWPS /gauges list endpoint returns usgsId as null, so the join is by
    proximity (< 1.5 km) with usgsId used when present.
    """
    from app.lightning import haversine_km

    gauges: list[dict[str, Any]] = []
    by_usgs_id: dict[str, dict[str, Any]] = {}
    for gauge in payload.get("gauges", []):
        observed = (gauge.get("status") or {}).get("observed") or {}
        record = {
            "lid": gauge.get("lid"),
            "flood_category": observed.get("floodCategory"),
            "lat": gauge.get("latitude"),
            "lon": gauge.get("longitude"),
        }
        if gauge.get("usgsId"):
            by_usgs_id[str(gauge["usgsId"])] = record
        if record["lat"] is not None and record["lon"] is not None:
            gauges.append(record)

    for site in sites:
        match = by_usgs_id.get(site["site_id"])
        if match is None and site.get("lat") is not None and site.get("lon") is not None:
            best_km = 1.5
            for gauge in gauges:
                distance = haversine_km(site["lat"], site["lon"], gauge["lat"], gauge["lon"])
                if distance < best_km:
                    best_km = distance
                    match = gauge
        site["lid"] = match["lid"] if match else None
        site["flood_category"] = match["flood_category"] if match else None


@router.get("/gages")
async def gages(
    state: Annotated[AppState, Depends(get_state)],
    west: Annotated[float, Query(ge=-180, le=180)],
    south: Annotated[float, Query(ge=-90, le=90)],
    east: Annotated[float, Query(ge=-180, le=180)],
    north: Annotated[float, Query(ge=-90, le=90)],
) -> dict[str, Any]:
    """Active gages in a bounding box with latest discharge/stage and, when
    NWPS knows the gauge, its flood category."""
    usgs = await state.usgs_water.instantaneous_by_bbox(west, south, east, north)
    sites = parse_usgs_iv(usgs.data)
    try:
        nwps = await state.nwps.gauges_by_bbox(west, south, east, north)
        merge_nwps_status(sites, nwps.data)
    except UpstreamError:
        for site in sites:
            site["lid"] = None
            site["flood_category"] = None
    combined = FetchResult(sites, usgs.cached_at, usgs.stale, usgs.from_cache)
    return envelope(combined, "usgs-water")


@router.get("/series")
async def series(
    state: Annotated[AppState, Depends(get_state)],
    site: Annotated[str, Query(min_length=8, max_length=15, pattern=r"^\d+$")],
    period: Annotated[str, Query(pattern=r"^P\d{1,2}D$")] = "P7D",
) -> dict[str, Any]:
    """Recent instantaneous discharge/stage series for one site (charting)."""
    result = await state.usgs_water.instantaneous_by_site([site], period)
    return envelope(result, "usgs-water")


@router.get("/gauge/{lid}")
async def gauge_detail(lid: str, state: Annotated[AppState, Depends(get_state)]) -> dict[str, Any]:
    """NWPS gauge detail: flood categories + observed/forecast stage."""
    result = await state.nwps.gauge_stageflow(lid)
    return envelope(result, "nwps")
