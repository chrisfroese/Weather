"""Shared test fixtures. Uses anyio's pytest plugin (ships with FastAPI's deps)."""

import os
from pathlib import Path

import pytest
from cryptography.fernet import Fernet

# Keep the GLM ingest worker (network downloads) out of app-lifespan tests.
os.environ.setdefault("LIGHTNING_INGEST", "false")

# Admin + secrets config for sensor CRUD tests (env beats .env values).
os.environ.setdefault("ADMIN_USERNAME", "admin")
os.environ.setdefault("ADMIN_PASSWORD", "test-admin-pass")
os.environ.setdefault("SENSOR_SECRET_KEY", Fernet.generate_key().decode())

# Isolated test database, recreated per test run.
_TEST_DB = Path(__file__).parent / "test_app.db"
os.environ.setdefault("DATABASE_URL", f"sqlite+aiosqlite:///{_TEST_DB.as_posix()}")
if _TEST_DB.exists():
    _TEST_DB.unlink()


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"
