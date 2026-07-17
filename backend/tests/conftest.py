"""Shared test fixtures. Uses anyio's pytest plugin (ships with FastAPI's deps)."""

import os

import pytest

# Keep the GLM ingest worker (network downloads) out of app-lifespan tests.
os.environ.setdefault("LIGHTNING_INGEST", "false")


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"
