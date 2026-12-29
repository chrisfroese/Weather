"""FastAPI application entry point.

No upstream data source; wires middleware, lifespan-managed shared state
(HTTP client, cache, rate limiter, upstream clients), error mapping, and
the health check. Feature routers land in later phases.
"""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.cache import RedisCache
from app.config import get_settings
from app.db import init_db
from app.deps import AppState, build_state
from app.obs import setup_logging
from app.ratelimit import RateLimitExceeded
from app.routers import (
    air,
    alerts,
    astro,
    fires,
    geocode,
    history,
    lightning,
    sensors,
    tides,
    uv,
    water,
    weather,
)
from app.sensor_poller import SensorPoller
from app.upstream import UpstreamError

settings = get_settings()
setup_logging(settings.log_level, settings.secret_values())


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    state = build_state(settings)
    app.state.app_state = state
    await init_db(state.engine)
    tasks: list[asyncio.Task[None]] = []
    if state.glm_worker is not None:
        tasks.append(asyncio.create_task(state.glm_worker.run()))
    poller = SensorPoller(state.sessions, state.http, settings)
    tasks.append(asyncio.create_task(poller.run()))
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
        await state.http.aclose()
        await state.engine.dispose()


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(geocode.router)
app.include_router(weather.router)
app.include_router(alerts.router)
app.include_router(astro.router)
app.include_router(uv.router)
app.include_router(air.router)
app.include_router(lightning.router)
app.include_router(water.router)
app.include_router(tides.router)
app.include_router(fires.router)
app.include_router(history.router)
app.include_router(sensors.admin_router)
app.include_router(sensors.public_router)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        status_code=429,
        content={"error": str(exc), "source": exc.source},
        headers={"Retry-After": str(int(exc.retry_after_seconds) + 1)},
    )


@app.exception_handler(UpstreamError)
async def upstream_error_handler(request: Request, exc: UpstreamError) -> JSONResponse:
    return JSONResponse(
        status_code=502,
        content={"error": str(exc), "source": exc.source},
    )


@app.get("/healthz")
async def healthz(request: Request) -> dict[str, Any]:
    state: AppState = request.app.state.app_state
    cache_backend = "redis" if isinstance(state.cache, RedisCache) else "memory"
    health: dict[str, Any] = {
        "status": "ok",
        "cache_backend": cache_backend,
        "keys_configured": {
            "ncei": bool(settings.ncei_cdo_token),
            "airnow": bool(settings.airnow_api_key),
            "firms": bool(settings.firms_map_key),
            "aqs": bool(settings.aqs_email and settings.aqs_key),
            "nws_user_agent_email": bool(settings.nws_user_agent_email),
        },
    }
    if isinstance(state.cache, RedisCache):
        health["redis_ok"] = await state.cache.ping()
    return health
