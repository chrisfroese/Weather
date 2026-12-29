# Weather — Environmental Awareness Dashboard

A web app for real-time and historical environmental awareness: weather,
atmospheric conditions, astronomy, hydrology, ocean conditions, and active
fires for any user-selected location. Data comes from authoritative public
APIs (NWS, NOAA, EPA, USGS, USNO, NASA) — see
[docs/weather-apis-overview.md](docs/weather-apis-overview.md) for the full
source catalog and reliability notes.

The interface is a layered interactive map (MapLibre GL) alongside a
customizable dashboard of visualization widgets.

## Architecture

```text
frontend/   React + TypeScript + Vite · TanStack Query · Tailwind ·
            MapLibre GL · Recharts · dnd-kit
backend/    Python + FastAPI — proxies all upstream APIs, enforces caching
            and rate limits, holds API keys, serves the sensor admin
docs/       API source catalog and project documentation
```

The frontend never calls upstream APIs directly; everything goes through the
backend proxy, which caches responses (Redis if configured, in-memory with a
persisted fallback file otherwise) and enforces per-source rate limits.

## Prerequisites

- Python 3.12+
- Node.js 20+ (LTS)
- Docker + Docker Compose (deployment only; not needed for local dev)
- Redis (optional — the app falls back to an in-memory cache)

## Setup

1. **Environment:**

   ```sh
   cp .env.example .env
   # Fill in the values — each key in .env.example links to where to get it.
   ```

   Required immediately: `NWS_USER_AGENT_EMAIL` (any contact email) and
   `SENSOR_SECRET_KEY`. The upstream API keys (`NCEI_CDO_TOKEN`,
   `AIRNOW_API_KEY`, `FIRMS_MAP_KEY`) are free and only needed once their
   features come online; the app degrades gracefully without them.

2. **Backend:**

   ```sh
   cd backend
   python -m venv .venv
   .venv\Scripts\activate        # Windows — use `source .venv/bin/activate` on POSIX
   pip install -e ".[dev]"
   uvicorn app.main:app --reload --port 8000
   ```

   Health check: <http://localhost:8000/healthz>

3. **Frontend:**

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

   App: <http://localhost:5173> (proxies `/api` to the backend)

4. **Every time after that**, start both with one command, from any folder
   (Linux or WSL; Ctrl+C stops both):

   ```sh
   /path/to/Weather/dev.sh
   ```

## Docker (deployment)

```sh
docker compose up --build
```

Brings up backend, frontend (static build behind nginx), and Redis.
Designed for a single-VPS deployment.

## Quality checks

| Check       | Backend (`cd backend`)   | Frontend (`cd frontend`) |
| ----------- | ------------------------ | ------------------------ |
| Lint        | `ruff check .`           | `npm run lint`           |
| Format      | `ruff format --check .`  | —                        |
| Types       | `mypy app`               | `npm run typecheck`      |
| Tests       | `pytest`                 | `npm test`               |

## Features

- **Map** (MapLibre GL): toggleable, opacity-controlled layers — NWS alerts
  (severity-colored), AQI, GLM lightning (rolling 60 min), streamflow gages
  (NWPS flood status), tide stations, fire hotspots + NIFC incidents, local
  sensors, day/night terminator. Click any feature for details + source link.
- **Dashboard**: 14 widget types (conditions, forecasts, wind, alerts, AQI, UV,
  sun/moon, tides, streamflow, fires, lightning, prior-years, sensors) with
  add/remove, drag-or-keyboard reorder, and per-widget location pinning —
  all persisted locally.
- **History** (`/history`): date-range comparison of observed daily
  temperatures vs. long-term normals and the upcoming forecast.
- **Sensor admin** (`/admin`, Basic Auth): register your own sensor
  endpoints (HTTP-JSON or Prometheus in v1); the backend polls them and
  exposes readings as a map layer + widget. Secrets encrypted at rest.
- **Reliability**: server-side caching with per-source hard rate limits;
  upstream outages serve the last cached data with a "cached from" badge.

## Data sources & attribution

Every upstream API, its operating agency, and required attribution will be
listed at the `/sources` route in the app and is cataloged in
[docs/weather-apis-overview.md](docs/weather-apis-overview.md). Geocoding by
[Nominatim / OpenStreetMap](https://nominatim.org/) — © OpenStreetMap
contributors.
