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

## Data sources & attribution

Every upstream API, its operating agency, and required attribution will be
listed at the `/sources` route in the app and is cataloged in
[docs/weather-apis-overview.md](docs/weather-apis-overview.md). Geocoding by
[Nominatim / OpenStreetMap](https://nominatim.org/) — © OpenStreetMap
contributors.
