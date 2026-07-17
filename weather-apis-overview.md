# Weather & Atmospheric APIs — Overview

A high-level survey of public APIs covering weather, severe-weather alerts, air quality, climate/historical data, UV/solar radiation, and pollen. Each entry notes who runs it, what it offers, how to access it, and a reliability note (whether the data is verifiable / from an authoritative source).

Compiled April 2026.

---

## 1. NOAA / NWS — U.S. Government Weather

### National Weather Service API — `api.weather.gov`
The primary public API for U.S. weather forecasts, observations, and alerts. Run by the National Weather Service (a division of NOAA). Free, no API key required, but a `User-Agent` header identifying your application is required. Default response format is GeoJSON; alerts are also available in Common Alerting Protocol (CAP) v1.2 XML and ATOM. Recommended request rate: no more than once every ~30 seconds per resource. Covers point forecasts, gridded forecasts, observations from METAR stations, zones, and products.

Reliability: Authoritative — the NWS is the official source of weather forecasts and warnings for the United States. Data is verifiable against the same products distributed to broadcasters and emergency managers. Documentation is community-maintained on GitHub by NWS staff.

- Docs: https://www.weather.gov/documentation/services-web-api
- Community docs/FAQ: https://weather-gov.github.io/api/
- OpenAPI spec: https://api.weather.gov/openapi.json

### NWS Alerts — `/alerts/active`
A subset of `api.weather.gov` specifically for active watches, warnings, and advisories (severe weather, floods, winter storms, marine, etc.). Supports filtering by point, area (state), zone, or event type. Output formats: JSON-LD (default), CAP XML, ATOM.

Reliability: Same official NWS feed used by emergency-alert systems and broadcasters.

- Docs: https://www.weather.gov/documentation/services-web-alerts
- Example: `https://api.weather.gov/alerts/active?point=38.98,-76.94`

### NCEI Climate Data Online (CDO) v2 API
Run by NOAA's National Centers for Environmental Information. Provides historical/archival weather and climate data — daily summaries (GHCN-Daily), normals, hourly observations, monthly summaries, station metadata, and global datasets. Requires a free token. Limits: 5 requests/sec, 10,000 requests/day. JSON responses.

Reliability: Authoritative archival source for U.S. and global historical weather records. Same data underlies most climate research.

- Docs: https://www.ncdc.noaa.gov/cdo-web/webservices/v2
- Token request: https://www.ncei.noaa.gov/cdo-web/token
- Broader NCEI access portal: https://www.ncei.noaa.gov/access

### NCEI Data Service API
A newer NCEI access layer for direct programmatic data delivery (CSV, JSON, NetCDF) across many NCEI archives, beyond what CDO v2 covers.

- Docs: https://www.ncei.noaa.gov/support/access-data-service-api-user-documentation

### NOAA Space Weather Prediction Center (SWPC)
Official U.S. source for space-weather alerts, geomagnetic indices (Kp, Ap), solar wind (real-time from DSCOVR/ACE), solar X-ray flux, aurora forecasts, and related products. Data is published as static and rolling JSON files from `services.swpc.noaa.gov` rather than a queryable REST API, but is well-structured and free.

Reliability: Official U.S. space-weather source; widely used by power-grid operators, airlines, and satellite operators.

- Site: https://www.swpc.noaa.gov/
- Data access: https://www.swpc.noaa.gov/content/data-access
- Real-time solar wind: https://www.swpc.noaa.gov/products/real-time-solar-wind

### NOAA National Water Prediction Service (NWPS) API
Stream gauges, river forecasts, flood inundation maps. Useful when atmospheric conditions translate to hydrologic impact.

- API info: https://water.noaa.gov/about/api

---

## 2. EPA — U.S. Air Quality and UV

### AirNow API
Run by the EPA in partnership with NOAA, NPS, tribal/state/local agencies, and Environment Canada. Real-time and forecast Air Quality Index (AQI) for the U.S., Canada, and Mexico — pollutants include O3, PM2.5, PM10, CO, NO2, SO2. ~2,500 monitoring stations, ~500 forecast cities. REST endpoints; free key required; ~500 requests/hour limit.

Reliability: Authoritative for *real-time* AQI display; EPA notes that AirNow values are preliminary and not for regulatory use. For verified/regulatory data use AQS (below).

- Docs: https://docs.airnowapi.org/
- Site: https://www.airnow.gov/

### EPA Air Quality System (AQS) API
The official quality-assured archive of U.S. ambient air-quality monitoring data — what AirNow values eventually become after validation. Used for compliance, research, and regulatory work.

Reliability: Authoritative and verifiable; this is the EPA's gold-standard record.

- Docs: https://aqs.epa.gov/aqsweb/documents/data_api.html

### EPA UV Index API (Envirofacts)
Hourly and daily UV Index forecasts by ZIP code or city/state. Output formats: XML (default), JSON, CSV, Excel. Free, no key required.

Reliability: Joint EPA/NOAA product; the same UV Index reported in NWS forecasts.

- Docs: https://www.epa.gov/enviro/web-services
- UV applications page: https://www.epa.gov/sunsafety/uv-index-applications

---

## 3. Other Authoritative / Public Atmospheric APIs

### Open-Meteo
Open-source, free for non-commercial use (commercial tiers available). Aggregates national weather-service models (DWD ICON, NOAA GFS/HRRR, ECMWF IFS, Météo-France ARPEGE/AROME, JMA, etc.) and re-serves them as a clean JSON API. No API key required for non-commercial. Endpoints for forecasts, historical (ERA5), marine, air quality (CAMS-derived), flood, climate-projection, and ensemble data.

Reliability: Data itself comes from authoritative national models, so individual values are verifiable against the upstream sources. Service uptime is reported around 99%. Because it's a re-distribution layer rather than an originating agency, mission-critical use should still be cross-checked against the upstream provider.

- Site/docs: https://open-meteo.com/en/docs

### Copernicus Atmosphere Monitoring Service (CAMS) — ECMWF / EU
Run by ECMWF on behalf of the European Commission. Free, open, global data on atmospheric composition: aerosols, greenhouse gases, reactive gases, UV, solar radiation, fire emissions (GFAS), pollen for Europe, dust, volcanic ash. Access via the Atmosphere Data Store (ADS) web UI or the CDS/ADS Python API (`cdsapi`); requires a free account.

Reliability: Authoritative European source for atmospheric composition. Widely used in scientific publications.

- Site: https://atmosphere.copernicus.eu/
- Data Store: https://ads.atmosphere.copernicus.eu/

### NASA POWER (Prediction Of Worldwide Energy Resource)
NASA Langley project. Daily, monthly, climatology, and hourly meteorological + solar parameters globally, derived from satellite observations and reanalysis (MERRA-2, CERES). REST APIs returning JSON, CSV, NetCDF, ASCII. No API key.

Reliability: Authoritative scientific source from NASA; commonly used in agriculture, renewable-energy modeling, and climatology.

- Docs: https://power.larc.nasa.gov/docs/services/api/

### UK Met Office — Weather DataHub
The Met Office's current public/commercial API platform. Replaces the legacy DataPoint service, which has been decommissioned. Offers Global spot forecasts (~45,000 sites), UK forecasts, observations, and atmospheric model data. Account required; tiered access.

Reliability: Authoritative — the UK's national meteorological service.

- Site: https://www.metoffice.gov.uk/services/data/met-office-weather-datahub

### Environment and Climate Change Canada — MSC GeoMet
Meteorological Service of Canada's open-data platform. Free, anonymous access. Provides forecasts, radar, alerts, climate data, and numerical weather prediction model output via OGC standards (WMS, WFS, WCS, OGC API — Features). Operational 24/7.

Reliability: Authoritative — Canada's national meteorological service.

- Portal: https://api.weather.gc.ca/
- Docs: https://eccc-msc.github.io/open-data/msc-geomet/readme_en/

### USGS Water Data & Earthquake APIs
Not strictly atmospheric, but commonly paired with weather data: USGS provides streamflow/hydrology APIs (relevant for flood/precipitation impact studies) and the Earthquake Catalog API (FDSN-event standard, GeoJSON output).

Reliability: Authoritative U.S. government source.

- API index: https://www.usgs.gov/products/web-tools/apis
- Earthquakes: https://earthquake.usgs.gov/fdsnws/event/1/

---

## 4. Lightning Strike Data

There is no NWS-style "give me a JSON list of recent lightning strikes" REST endpoint from the U.S. government. Lightning data comes in two flavors: government satellite data (free, file-based) and commercial ground-network data (subscription, pinpoint accurate).

### NOAA GOES GLM (Geostationary Lightning Mapper) — authoritative, free
The Geostationary Lightning Mapper is an optical lightning detector aboard the GOES-East and GOES-West satellites (currently GOES-19 and GOES-18). It continuously maps in-cloud, cloud-to-cloud, and cloud-to-ground flashes across the Western Hemisphere. The Level-2 product (`GLM-L2-LCFA`) lists individual events, groups, and flashes with lat/lon, timestamp, and energy, in netCDF-4. New files are published roughly every 20 seconds.

Access is via the NOAA Open Data Dissemination (NODD) program — public, free, no API key — through AWS S3, Google Cloud, or Azure Blob storage. There is also an archive at NCEI for historical data. Real-time imagery is also available on NESDIS STAR.

Reliability: Authoritative U.S. government source; this is the same data used in NWS forecast offices. Verifiable against the NCEI archive. The trade-off: GLM detects optical flash signatures from space, so it has somewhat lower point-location accuracy than ground-based networks but excellent areal coverage including over oceans.

- GLM L2 dataset metadata: https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C01527
- AWS S3 bucket: `noaa-goes19` (and `noaa-goes18`), prefix `GLM-L2-LCFA/`
- NODD on AWS: https://registry.opendata.aws/collab/noaa/
- NESDIS GLM page: https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/geostationary-lightning-mapper-glm

### Blitzortung.org — community network, free
Volunteer-operated worldwide ground-based detection network. Real-time strike data is publicly viewable on `lightningmaps.org`. Programmatic access is via a public MQTT/WebSocket feed; full data download generally requires running a contributing station. There's a community PHP tool ("MyBlitzortung") that pulls and renders the feed for embedding on a site.

Reliability: Reasonable global coverage but accuracy and station density vary by region. Not an official source — fine for hobby/visualization use, not for safety-critical decisions. Data usage is governed by their community policy; respect it.

- Site: https://www.blitzortung.org/
- Map: https://map.blitzortung.org/
- Integration docs: https://www.lightningmaps.org/doc/integration

### Vaisala — commercial, authoritative
Operates the U.S. National Lightning Detection Network (NLDN) and the Global Lightning Detection Network (GLD360). Highest pinpoint accuracy and millisecond timing of any source. Offered as APIs ("Lightning Integrator API" for raw events with archive back to ~2016, "Lightning Threat Zone API" for nowcast polygons). Subscription required; pricing is enterprise-tier.

Reliability: Industry-standard for insurance, power utilities, aviation, and outdoor operations. Same NLDN data is licensed by NCEI for restricted research use. Verifiable against NCEI's licensed archive but not freely redistributable.

- Vaisala lightning data services: https://www.vaisala.com/en/digital-and-data-services/lightning
- Threat Zone API: https://www.vaisala.com/en/products/systems/lightning/lightning-threat-zone-API
- NCEI NLDN restricted dataset: https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C00989

### Earth Networks — commercial
Operates the Earth Networks Total Lightning Network (ENTLN). Real-time in-cloud and cloud-to-ground strike feed in JSON, CSV, UALF, or binary. Subscription required. Comparable to Vaisala in feature set; choice usually comes down to coverage in your area of interest and licensing terms.

- Product page: https://www.earthnetworks.com/product/lightning-data/

### Practical recommendation
For a web app: if free is required and continental-scale coverage is acceptable, pull GLM L2 from the NODD S3 bucket on a backend job and parse the netCDF — this is the cheapest authoritative path. If you need pinpoint accuracy for liability-sensitive work (e.g., outdoor venue safety), license Vaisala or Earth Networks.

---

## 5. Sunrise / Sunset & Astronomical APIs

### USNO Astronomical Applications API — authoritative, free
The U.S. Naval Observatory's Astronomical Applications Department API (v4) is the gold standard for sunrise, sunset, moonrise, moonset, twilight (civil/nautical/astronomical), solar/lunar position, moon phase, and eclipse data. Computes for any date 1700–2100 at any lat/lon. Free, no key required. JSON responses. Note: USNO has had service interruptions historically (the site was offline for an extended period 2019–2020 during a system migration), so for production it's worth caching aggressively and having a fallback.

Reliability: Authoritative — the USNO is the official U.S. source for astronomical timing data.

- API docs: https://aa.usno.navy.mil/data/api
- Department site: https://aa.usno.navy.mil/

### NOAA ESRL/GML Solar Calculator
Browser-based JavaScript calculator from NOAA Global Monitoring Laboratory implementing Meeus' Astronomical Algorithms. Not a remote API, but the JS source is permissively distributed and easy to embed for pure client-side calculation. Accuracy: ~1 minute between ±72° latitude.

- Site: https://gml.noaa.gov/grad/solcalc/

### sunrise-sunset.org / sunrisesunset.io — free, public
Simple REST APIs returning sunrise, sunset, dawn, dusk, solar noon, golden hour, and (as of April 2026) moonrise, moonset, moon phase, and moon illumination. No key, no signup. Attribution required. Computed using standard astronomical algorithms.

Reliability: Computed values, not instrumental measurements — accuracy depends on the math used (typically equivalent to USNO/Meeus to within a minute). Verifiable by comparison to USNO. Service uptime is good but not SLA-backed; cache results.

- sunrise-sunset.org: https://sunrise-sunset.org/api
- sunrisesunset.io: https://sunrisesunset.io/api/

### IPGeolocation Astronomy API
Sun, moon, planet rise/set/transit times, moon phase, illumination. Free tier available (~1k requests/day on the free plan). Requires API key.

- Docs: https://ipgeolocation.io/astronomy-api.html

### timeanddate.com Astronomy API
Comprehensive sun, moon, and planet data including precise phase percentages and seasonal events. Commercial — paid plans only, but trial keys available.

- Docs: https://dev.timeanddate.com/astro/

---

## 6. Other Related Free / Low-Cost APIs

### NOAA CO-OPS Tides & Currents API — authoritative, free
Run by NOAA's Center for Operational Oceanographic Products and Services. Real-time and predicted tide/water levels, currents, water temperature, conductivity, air temperature, barometric pressure, and wind from over 200 NWLON stations on U.S. coasts and the Great Lakes. Output formats: JSON, CSV, XML, KML, NetCDF. No API key required.

Reliability: Authoritative U.S. government source for tides; same data feeds NOAA tsunami warnings.

- API: https://api.tidesandcurrents.noaa.gov/api/prod/
- Metadata API: https://api.tidesandcurrents.noaa.gov/mdapi/prod/
- URL builder: https://tidesandcurrents.noaa.gov/api-helper/url-generator.html

### USGS Water Services (NWIS) — authoritative, free
Streamflow, gage height, water temperature, dissolved oxygen, and dozens of other parameters from USGS monitoring stations nationwide. REST API with JSON, XML, and tab-delimited output. Real-time + historical (back to ~2007 for instantaneous values; daily values go back further). API key recommended for higher rate limits but optional.

Reliability: Authoritative U.S. government hydrologic data; standard for flood monitoring and water-resource research.

- Docs: https://waterservices.usgs.gov/
- New unified APIs: https://api.waterdata.usgs.gov/

### NREL Solar Resource APIs — authoritative, free
National Renewable Energy Laboratory provides REST APIs for the National Solar Radiation Database (NSRDB) and a Solar Resource Data API (DNI/GHI/tilt averages). Free, requires a developer key from `developer.nrel.gov`. Good for solar-energy modeling and irradiance lookups.

- Solar APIs index: https://developer.nrel.gov/docs/solar/
- Solar Resource v1: https://developer.nrel.gov/docs/solar/solar-resource-v1/

### NREL Solar Position Algorithm (SPA / SOLPOS / SAMPA)
Reference implementations, not a remote API — C/Python code you can compile in. SPA is accurate to ±0.0003° for years -2000 to 6000; SAMPA additionally handles solar eclipses. Useful when you need authoritative sun/moon position math without an API call.

- SPA: https://midcdmz.nrel.gov/spa/
- SOLPOS: https://midcdmz.nrel.gov/solpos/

### CelesTrak — free, authoritative TLE data
Non-profit publishing two-line element (TLE) sets and OMM data for tracking satellites. Free, no key, no rate limit beyond fair use. Use with a propagation library (SGP4) to predict satellite passes locally — most production satellite trackers do exactly this rather than calling a hosted prediction service.

- TLE catalog: https://celestrak.org/NORAD/elements/

### N2YO Satellite Tracking API
REST API for satellite positions, visual pass predictions, and radio passes. Free with registration; rate-limited by tier. Built on top of CelesTrak data plus their own SGP4 propagation.

- Site: https://www.n2yo.com/

### Tomorrow.io / OpenWeather / Visual Crossing — commercial weather
Mentioned for completeness. All three offer generous free tiers (typically 1k–10k calls/day) and bundle weather, air quality, pollen (modeled), astronomical, and soil/agricultural endpoints into a single API. Useful when you want one integration instead of stitching together NWS + AirNow + USNO + CAMS, but data lineage gets murkier and cross-checking against authoritative sources is harder.

- OpenWeather: https://openweathermap.org/api
- Tomorrow.io: https://www.tomorrow.io/weather-api/
- Visual Crossing: https://www.visualcrossing.com/weather-api

---

## 7. Pollen / Allergen APIs — Caveat

There is no U.S. government pollen API of comparable status to NWS or AirNow. The National Allergy Bureau (NAB), run by the AAAAI, publishes counts but does not provide a public REST API. For programmatic pollen data, the realistic options are:

- **Copernicus CAMS European pollen forecasts** — authoritative for Europe (birch, olive, grass, ragweed, alder, mugwort), free via ADS.
- **Google Pollen API** — global 1×1 km grid, ML-derived; requires Google Maps Platform billing. Useful coverage but proprietary methodology.
- **Ambee, BreezoMeter (now part of Google), Tomorrow.io** — commercial APIs aggregating governmental sources plus modeling.
- **Polleninformation.at** — official Austrian service with a free API (key on request).

Reliability note: Outside Europe, pollen API values are largely modeled rather than measured at high density. Treat them as forecasts, not ground truth, and check the provider's stated source stations.

- Google Pollen: https://developers.google.com/maps/documentation/pollen/overview
- Polleninformation: https://www.polleninformation.at/en/data-interface

---

## 8. Quick Reliability Summary

Authoritative & verifiable (data originates with the publishing agency):
NWS api.weather.gov, NWS Alerts, NCEI CDO/Data Service, NOAA SWPC, NOAA NWPS, NOAA GOES GLM (via NODD/NCEI), NOAA CO-OPS Tides & Currents, NOAA GML Solar Calculator, USNO Astronomical Applications, EPA AirNow, EPA AQS, EPA UV (Envirofacts), Copernicus CAMS, NASA POWER, NREL Solar APIs, UK Met Office DataHub, ECCC MSC GeoMet, USGS Water Services, USGS APIs, CelesTrak.

Authoritative but commercial / licensed (verifiable upstream, not freely redistributable):
Vaisala NLDN/GLD360, Earth Networks ENTLN.

Re-distribution / aggregation layers (verifiable against upstream sources):
Open-Meteo (re-serves NOAA, ECMWF, DWD, Météo-France, JMA, etc.), N2YO (uses CelesTrak TLEs).

Computed-from-algorithm (verifiable by comparison to USNO/Meeus):
sunrise-sunset.org, sunrisesunset.io, IPGeolocation Astronomy.

Community-operated (best-effort, not for safety-critical use):
Blitzortung.org.

Modeled / proprietary (useful but not directly verifiable from public observations):
Google Pollen API, Ambee, Tomorrow.io, OpenWeather pollen/AQI, Visual Crossing.

Avoid for production without cross-checking: legacy or community-mirrored endpoints (e.g., archived DataPoint URLs) — confirm the upstream service is still operational before depending on any non-official wrapper.

---

## 9. Practical Notes for Web-App Integration

- All listed government APIs work fine from a typical PHP / Node / Python backend. CORS is restrictive on several (notably AirNow and api.weather.gov), so call them server-side and cache.
- `User-Agent` is required by `api.weather.gov` — set something identifying your app and a contact email.
- Rate limits to remember: NCEI CDO 5/s & 10k/day; AirNow 500/hr; NWS soft ~30s/request; Open-Meteo 10k/day for free.
- For severe-weather alerts in production, prefer the CAP XML feed (it's the standard format used by IPAWS/EAS) and parse with a CAP library rather than ad-hoc JSON.
- For historical/climate work, NCEI + NASA POWER + Copernicus together cover most needs at no cost.

---

## Sources

- NWS API documentation: https://www.weather.gov/documentation/services-web-api
- NWS API community docs: https://weather-gov.github.io/api/
- NWS Alerts service: https://www.weather.gov/documentation/services-web-alerts
- NCEI CDO v2 API: https://www.ncdc.noaa.gov/cdo-web/webservices/v2
- NCEI Data Service API: https://www.ncei.noaa.gov/support/access-data-service-api-user-documentation
- NCEI Access portal: https://www.ncei.noaa.gov/access
- NOAA Space Weather Prediction Center: https://www.swpc.noaa.gov/content/data-access
- NOAA National Water Prediction Service: https://water.noaa.gov/about/api
- EPA AirNow API docs: https://docs.airnowapi.org/
- EPA AQS API: https://aqs.epa.gov/aqsweb/documents/data_api.html
- EPA Envirofacts / UV: https://www.epa.gov/enviro/web-services
- Open-Meteo: https://open-meteo.com/en/docs
- Copernicus CAMS: https://atmosphere.copernicus.eu/
- Copernicus Atmosphere Data Store: https://ads.atmosphere.copernicus.eu/
- NASA POWER: https://power.larc.nasa.gov/docs/services/api/
- UK Met Office Weather DataHub: https://www.metoffice.gov.uk/services/data/met-office-weather-datahub
- Environment Canada MSC GeoMet: https://api.weather.gc.ca/
- USGS APIs: https://www.usgs.gov/products/web-tools/apis
- Google Pollen API: https://developers.google.com/maps/documentation/pollen/overview
- Polleninformation.at: https://www.polleninformation.at/en/data-interface
- NOAA GOES GLM L2 metadata (NCEI): https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C01527
- NESDIS GLM page: https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/geostationary-lightning-mapper-glm
- NOAA Open Data Dissemination on AWS: https://registry.opendata.aws/collab/noaa/
- Blitzortung: https://www.blitzortung.org/
- LightningMaps integration docs: https://www.lightningmaps.org/doc/integration
- Vaisala lightning services: https://www.vaisala.com/en/digital-and-data-services/lightning
- Earth Networks lightning data: https://www.earthnetworks.com/product/lightning-data/
- USNO Astronomical Applications API: https://aa.usno.navy.mil/data/api
- NOAA GML Solar Calculator: https://gml.noaa.gov/grad/solcalc/
- sunrise-sunset.org: https://sunrise-sunset.org/api
- sunrisesunset.io: https://sunrisesunset.io/api/
- IPGeolocation Astronomy API: https://ipgeolocation.io/astronomy-api.html
- NOAA CO-OPS Tides & Currents API: https://api.tidesandcurrents.noaa.gov/api/prod/
- USGS Water Services: https://waterservices.usgs.gov/
- NREL Developer (Solar): https://developer.nrel.gov/docs/solar/
- NREL Solar Position Algorithm (SPA): https://midcdmz.nrel.gov/spa/
- CelesTrak (TLE data): https://celestrak.org/NORAD/elements/
- N2YO satellite tracking: https://www.n2yo.com/
