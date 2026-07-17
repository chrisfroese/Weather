### Role

You are building an advanced web application for real-time and historical environmental awareness. You are the sole engineer on this project; make pragmatic architectural decisions, ask before making assumptions that would be hard to reverse.

### Goal

Build a production-quality web app that visualizes weather, atmospheric conditions, astronomical data, hydrology, ocean conditions, and active fire information for a user-selected location. Data comes from authoritative public APIs (primarily U.S. government sources), plus optional local sensor feeds. The interface is a layered interactive map alongside a customizable dashboard of visualizations.

### Reference materials

A companion document, `weather-apis-overview.md`, catalogs the APIs I want you to use as data sources and notes their reliability. Read it first. Use only APIs listed as **authoritative** or **authoritative-commercial** unless I explicitly approve something else. If you find an API in the doc that you think is a poor fit for a given feature, flag it and propose an alternative before writing code.

### Scope

**In scope:**

- Current conditions, forecasts, active watches/warnings, and historical lookups for the six domains below.
- Interactive map with toggleable layers.
- Reorderable, add/remove dashboard of visualization widgets.
- Admin configuration UI for registering local sensor endpoints.
- Location search (geocoding) and "use my location" (browser geolocation).
- Server-side caching of upstream API responses.

**Out of scope (v1):**

- Multi-user accounts / social features.
- Push notifications / SMS alerts.
- Mobile native apps (responsive web only).
- Historical data older than what each upstream API provides for free.

### Data domains and required sources

For each domain, use the specific APIs below. Do not swap in a proprietary aggregator without asking.

1. **Weather (current + forecast)** — NWS `api.weather.gov` (U.S.), Open-Meteo (fallback / international).
2. **Watches, warnings, alerts** — NWS Alerts `/alerts/active` (CAP + JSON-LD).
3. **Historical weather / climate** — NOAA NCEI CDO v2 API (requires free token).
4. **Air quality** — EPA AirNow (real-time forecast/observations); EPA AQS (verified historical).
5. **UV Index** — EPA Envirofacts UV Hourly/Daily.
6. **Sunrise/sunset, moonrise/moonset, phase, position** — USNO Astronomical Applications API v4 (primary); NOAA GML Solar Calculator JS for pure client-side fallback.
7. **Rivers / streams / flood** — USGS Water Services (NWIS); NOAA National Water Prediction Service.
8. **Ocean / tides / coastal** — NOAA CO-OPS Tides & Currents API.
9. **Space weather / geomagnetic** — NOAA SWPC JSON products.
10. **Active fires** — NASA FIRMS (satellite hotspots), NIFC / InciWeb (incident details), NWS Fire Weather Watches/Red Flag Warnings via NWS Alerts.
11. **Local sensor feeds** — see admin configuration section.

If a source in `weather-apis-overview.md` is more appropriate for a given feature, use it and note the choice in code comments.

### Feature requirements

**Map (primary view)**

- Base map: Leaflet + Stamen.
- Layer toggle panel: radar, satellite (visible + IR), NWS alerts (color-coded by event), air quality (AQI shading), lightning (GLM flashes, past 60 min), fire hotspots (FIRMS), streamflow gages (color by percentile), tide stations, sunrise/sunset terminator line, cloud cover.
- Layers must be independently togglable and stackable with opacity controls.
- Clicking a feature on the map opens a detail popover with the underlying data and a link to the source.
- Layer state (which layers are on) persists per user in `localStorage`.

**Dashboard (secondary view, side-by-side or below map)**

- Grid of widgets: current conditions, 7-day forecast, hourly forecast chart, active alerts list, AQI + pollutants, UV index, moon phase + sun/moon rise-set, tide chart, streamflow chart, fire summary, lightning count, historical comparison ("this day in prior years").
- User can add, remove, and drag-to-reorder widgets.
- Each widget declares the location it uses; default is the map's selected location, but a widget can be pinned to a different one.
- Widget layout persists per user in `localStorage`.

**Location selection**

- Geocoding: Nominatim (free, attribution required), or MapTiler.
- "Use my location" via browser geolocation with graceful fallback.
- Recent-locations list (last 10, stored locally).

**Admin — local sensor configuration**

- Admin-only route Basic Auth.
- CRUD UI for sensor sources with fields: `name`, `sensor_type` (temperature, humidity, wind, rain gauge, custom), `location` (lat/lon), `endpoint_url`, `protocol` (HTTP-JSON, MQTT, InfluxDB, Prometheus, custom), `poll_interval_seconds`, `auth_config` (encrypted at rest), `field_mapping` (JSON path or template mapping raw response to canonical fields), `active` boolean.
- Sensor data appears as an additional map layer and as available widget data sources.
- Configuration is stored in the app database; secrets are stored encrypted using a key from the environment.

**Historical data**

- Users can pick a date range and see historical observations charted against forecasts and against long-term normals.
- Source order: NCEI CDO for weather/climate; USGS NWIS for streamflow; EPA AQS for verified air quality; NOAA CO-OPS for tides.

### Non-functional requirements

- **Caching:** All upstream API responses are cached server-side. TTLs: current conditions 5 min, forecasts 30 min, historical data 24 hours, static reference data 7 days. Respect any upstream `Cache-Control`. Never make the same upstream request twice within its TTL.
- **Rate limits to enforce as hard limits:** NWS ~1 request per 30 s per resource, NCEI 5/s and 10k/day, AirNow 500/hr, Open-Meteo 10k/day. Fail closed with a helpful error rather than exceeding.
- **Attribution:** Display data-source credits per source, per WMO/agency terms. Include a `/sources` route listing every API used and the underlying agency.
- **User-Agent:** All calls to `api.weather.gov` must send an identifying `User-Agent` header including an email.
- **Accessibility:** WCAG 2.1 AA — keyboard navigable, screen-reader labels on all interactive elements, color-blind-safe layer palettes (do not rely on red/green alone), respect `prefers-reduced-motion`.
- **Responsive:** Works well from 360px mobile to 4K desktop; map/dashboard stack vertically on narrow screens.
- **Performance:** First contentful paint under 2 s on a fast 3G connection with a warm cache. Map interactions at 60 fps for typical zoom/pan.
- **Reliability:** If an upstream API is down, show the last cached data with a clear "cached from [timestamp]" badge; do not hide the failure.
- **Observability:** Structured logs for every upstream call (source, status, latency, cache hit/miss).

### Tech stack

- **Frontend:** React + TypeScript + Vite, TanStack Query for data, Tailwind, MapLibre GL for the map, Recharts or D3 for charts, dnd-kit for widget reordering.
- **Backend:** Python + FastAPI. The backend proxies upstream APIs, handles caching, holds API keys, and serves the sensor admin.]
- **Cache:** Redis if available, else in-memory with a persisted fallback file.
- **Database:** SQLite for v1 (sensor config + user preferences if we add accounts later); design so a swap to Postgres is one config change.
- **Deployment:** Docker Compose on a single VPS.

### Deliverables — phased

Work in this order. Complete and commit each phase before starting the next.

1. **Repo skeleton + docs:** README with setup, `.env.example` with every key needed, `weather-apis-overview.md` copied into `/docs`.
2. **Backend API proxy layer:** typed clients for each upstream source, caching, rate-limit enforcement, health-check endpoint.
3. **Frontend shell:** routing, layout with map + dashboard split, base map with location search.
4. **Layer 1 — Weather + Alerts:** current conditions widget, 7-day forecast widget, active alerts layer on map + widget.
5. **Layer 2 — Astronomy + UV:** sun/moon widget, UV widget, terminator on map.
6. **Layer 3 — Air quality + lightning:** AQI layer + widget, GLM lightning layer + widget.
7. **Layer 4 — Water + tides:** streamflow layer + widget, tide widget, flood alerts.
8. **Layer 5 — Fires:** FIRMS hotspots layer, NIFC incident popovers, red-flag warnings.
9. **Historical data view:** date-range picker + comparison chart.
10. **Widget dashboard UX:** add/remove/reorder, per-widget location pinning, persistence.
11. **Sensor admin:** CRUD, encrypted secrets, polling worker, exposure as layer + widget data source.
12. **Polish:** accessibility audit, performance pass, `/sources` page.

At the end of each phase, run: linter, type-check, existing tests, and a manual smoke test list you propose in advance.

### Constraints and rules

- Do not use scraping. Every data source must be a documented public API.
- Do not commit API keys or `.env` files. Use `.env.example`.
- Do not add a third-party dependency without a one-line justification in the commit message.
- When an upstream API's docs are unclear, cite the docs URL you consulted in a comment above the call.
- Write tests for the caching layer, rate limiter, and sensor-config CRUD from day one.
- Comment sparingly, but every module gets a top-of-file docstring stating its purpose and its upstream data source.

### How to proceed

Start by reading `weather-apis-overview.md`. Then propose a plan for phase 1 (repo skeleton). After I confirm, proceed phase-by-phase without further check-ins unless you hit a genuine blocker.
