"""Database setup and models.

No upstream data source. SQLite for v1 via SQLAlchemy async; swapping to
Postgres is a DATABASE_URL change only (no SQLite-specific SQL is used).
Stores local sensor source configuration; secrets are encrypted at rest
(see app/crypto.py).
"""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class SensorSource(Base):
    __tablename__ = "sensor_sources"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    sensor_type: Mapped[str]  # temperature | humidity | wind | rain_gauge | custom
    lat: Mapped[float]
    lon: Mapped[float]
    endpoint_url: Mapped[str]
    protocol: Mapped[str]  # http_json | mqtt | influxdb | prometheus | custom
    poll_interval_seconds: Mapped[int] = mapped_column(default=60)
    auth_config_encrypted: Mapped[str | None] = mapped_column(default=None)
    field_mapping_json: Mapped[str] = mapped_column(default="{}")
    active: Mapped[bool] = mapped_column(default=True)

    last_reading_json: Mapped[str | None] = mapped_column(default=None)
    last_polled_at: Mapped[float | None] = mapped_column(default=None)
    last_error: Mapped[str | None] = mapped_column(default=None)


def make_engine(database_url: str) -> AsyncEngine:
    return create_async_engine(database_url)


def make_sessionmaker(engine: AsyncEngine) -> async_sessionmaker:  # type: ignore[type-arg]
    return async_sessionmaker(engine, expire_on_commit=False)


async def init_db(engine: AsyncEngine) -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
