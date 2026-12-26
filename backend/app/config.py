"""Application settings loaded from environment variables / .env.

No upstream data source; this module only maps .env.example keys to a typed
settings object shared across the app.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # .env lives at the repo root (see README); "../.env" covers running from
    # backend/ in dev, ".env" covers container/other CWDs. Later files win.
    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "weather-dashboard"
    nws_user_agent_email: str = ""

    ncei_cdo_token: str = ""
    airnow_api_key: str = ""
    firms_map_key: str = ""
    aqs_email: str = ""
    aqs_key: str = ""

    admin_username: str = "admin"
    admin_password: str = ""
    sensor_secret_key: str = ""

    redis_url: str = ""
    database_url: str = "sqlite+aiosqlite:///./data/app.db"

    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    frontend_origin: str = "http://localhost:5173"

    log_level: str = "INFO"

    # GLM lightning ingest worker (downloads GOES GLM files continuously).
    lightning_ingest: bool = True

    def secret_values(self) -> list[str]:
        """Configured secrets, for redaction from log output."""
        return [
            value
            for value in (
                self.ncei_cdo_token,
                self.airnow_api_key,
                self.firms_map_key,
                self.aqs_key,
                self.admin_password,
                self.sensor_secret_key,
            )
            if value
        ]

    @property
    def nws_user_agent(self) -> str:
        """User-Agent required by api.weather.gov.

        https://www.weather.gov/documentation/services-web-api ("Authentication")
        """
        return f"({self.app_name}, {self.nws_user_agent_email})"


@lru_cache
def get_settings() -> Settings:
    return Settings()
