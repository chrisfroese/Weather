"""Lightning routes serving the GLM worker's rolling flash window.

Upstream data source: NOAA GOES GLM L2 via NODD S3 (see app/lightning.py).
"""

from __future__ import annotations

import time
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query

from app.deps import AppState, get_state

router = APIRouter(prefix="/lightning", tags=["lightning"])

Minutes = Annotated[int, Query(ge=1, le=60)]


def _meta(state: AppState) -> dict[str, Any]:
    worker = state.glm_worker
    last_ok = worker.last_poll_ok if worker else None
    return {
        "source": "glm",
        "cached_at": last_ok,
        "stale": last_ok is None or (time.time() - last_ok) > 300,
        "from_cache": True,
        "files_ingested": worker.files_ingested if worker else 0,
    }


def _require_worker(state: AppState) -> None:
    if state.glm_worker is None:
        raise HTTPException(
            status_code=503,
            detail="GLM lightning ingest is disabled (LIGHTNING_INGEST=false).",
        )


@router.get("/flashes")
async def flashes(
    state: Annotated[AppState, Depends(get_state)],
    west: Annotated[float, Query(ge=-180, le=180)] = -180,
    south: Annotated[float, Query(ge=-90, le=90)] = -90,
    east: Annotated[float, Query(ge=-180, le=180)] = 180,
    north: Annotated[float, Query(ge=-90, le=90)] = 90,
    minutes: Minutes = 60,
) -> dict[str, Any]:
    _require_worker(state)
    assert state.glm_worker is not None
    result = state.glm_worker.flashes_in(west, south, east, north, minutes)
    return {
        "data": {
            "count": len(result),
            "flashes": [
                {"time": f.time, "lat": f.lat, "lon": f.lon, "energy_j": f.energy_j}
                for f in result[:5000]  # cap payload; map sampling is fine
            ],
        },
        "meta": _meta(state),
    }


@router.get("/summary")
async def summary(
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    state: Annotated[AppState, Depends(get_state)],
    radius_km: Annotated[float, Query(gt=0, le=1000)] = 100,
    minutes: Minutes = 60,
) -> dict[str, Any]:
    _require_worker(state)
    assert state.glm_worker is not None
    data = state.glm_worker.summary_near(lat, lon, radius_km, minutes)
    return {"data": {**data, "radius_km": radius_km, "minutes": minutes}, "meta": _meta(state)}
