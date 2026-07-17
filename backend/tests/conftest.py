"""Shared test fixtures. Uses anyio's pytest plugin (ships with FastAPI's deps)."""

import pytest


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"
