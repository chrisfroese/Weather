/** Typed fetch helpers for the backend proxy (/api in dev and prod). */

export interface Meta {
  cached_at: number
  stale: boolean
  from_cache: boolean
  source?: string
  station?: string
  area?: string
}

export interface Envelope<T> {
  data: T
  meta: Meta
}

export interface GeocodeResult {
  display_name: string
  lat: string
  lon: string
}

export async function apiGet<T>(path: string, params?: Record<string, string>): Promise<T> {
  const query = params ? `?${new URLSearchParams(params)}` : ''
  const response = await fetch(`/api${path}${query}`)
  if (!response.ok) {
    let detail = `${response.status}`
    try {
      const body: unknown = await response.json()
      if (body && typeof body === 'object' && 'error' in body) {
        detail = String((body as { error: unknown }).error)
      }
    } catch {
      // non-JSON error body; status alone is fine
    }
    throw new Error(detail)
  }
  return (await response.json()) as T
}

export function geocodeSearch(q: string): Promise<Envelope<GeocodeResult[]>> {
  return apiGet('/geocode/search', { q })
}

/* ---- Weather + alerts (NWS shapes are loose; fields are optional) ---- */

export interface NWSValue {
  value: number | null
  unitCode?: string
}

export interface NWSObservation {
  properties?: {
    textDescription?: string
    temperature?: NWSValue
    dewpoint?: NWSValue
    windSpeed?: NWSValue
    windDirection?: NWSValue
    barometricPressure?: NWSValue
    relativeHumidity?: NWSValue
    timestamp?: string
    icon?: string
  }
}

export interface OpenMeteoCurrent {
  current?: Record<string, number | string>
  current_units?: Record<string, string>
}

export interface NWSForecastPeriod {
  number: number
  name: string
  temperature: number
  temperatureUnit: string
  isDaytime: boolean
  startTime?: string
  windSpeed?: string
  windDirection?: string
  shortForecast?: string
  detailedForecast?: string
  probabilityOfPrecipitation?: NWSValue
  icon?: string
}

export interface NWSForecast {
  properties?: { periods?: NWSForecastPeriod[]; updated?: string }
  daily?: Record<string, (number | string)[]>
}

export interface AlertFeature {
  id?: string
  geometry: unknown
  properties: {
    event?: string
    severity?: string
    headline?: string
    areaDesc?: string
    description?: string
    instruction?: string
    effective?: string
    ends?: string
    expires?: string
    senderName?: string
    ['@id']?: string
  }
}

export interface AlertCollection {
  features?: AlertFeature[]
}

const coordParams = (lat: number, lon: number) => ({
  lat: lat.toFixed(4),
  lon: lon.toFixed(4),
})

export function weatherCurrent(
  lat: number,
  lon: number,
): Promise<Envelope<NWSObservation & OpenMeteoCurrent>> {
  return apiGet('/weather/current', coordParams(lat, lon))
}

export function weatherForecast(lat: number, lon: number): Promise<Envelope<NWSForecast>> {
  return apiGet('/weather/forecast', coordParams(lat, lon))
}

export function weatherForecastHourly(lat: number, lon: number): Promise<Envelope<NWSForecast>> {
  return apiGet('/weather/forecast/hourly', coordParams(lat, lon))
}

export interface WindHour {
  time: string
  speed_kmh: number
  gust_kmh: number | null
  direction_deg: number | null
}

export interface WindForecast {
  /** null when the source reports in UTC and doesn't know the place's clock. */
  utc_offset_min: number | null
  hours: WindHour[]
}

export function weatherWind(lat: number, lon: number): Promise<Envelope<WindForecast>> {
  return apiGet('/weather/wind', coordParams(lat, lon))
}

export function alertsActive(lat: number, lon: number): Promise<Envelope<AlertCollection>> {
  return apiGet('/alerts/active', coordParams(lat, lon))
}

export function alertsRegion(lat: number, lon: number): Promise<Envelope<AlertCollection>> {
  return apiGet('/alerts/region', coordParams(lat, lon))
}

/* ---- Astronomy + UV ---- */

export interface USNOPhenomenon {
  phen: string
  time: string
}

export interface USNOOneDay {
  properties?: {
    data?: {
      sundata?: USNOPhenomenon[]
      moondata?: USNOPhenomenon[]
      curphase?: string
      fracillum?: string
      closestphase?: { phase?: string; date?: string; time?: string }
    }
  }
}

export interface EPAUVDaily {
  ZIP?: number | string
  UV_INDEX?: number
  DATE?: string
}

export interface OpenMeteoUV {
  daily?: { time?: string[]; uv_index_max?: number[] }
}

/** `tzHours` is the offset from UTC that times are returned in. */
export function astroOneDay(
  lat: number,
  lon: number,
  tzHours: number,
): Promise<Envelope<USNOOneDay>> {
  return apiGet('/astro/oneday', { ...coordParams(lat, lon), tz: String(tzHours) })
}

export function uvDaily(lat: number, lon: number): Promise<Envelope<EPAUVDaily[] | OpenMeteoUV>> {
  return apiGet('/uv/daily', coordParams(lat, lon))
}

/* ---- Air quality + lightning ---- */

export interface AirNowObservation {
  ParameterName?: string
  AQI?: number | null
  Category?: { Name?: string }
  ReportingArea?: string
  SiteName?: string
  Latitude?: number | null
  Longitude?: number | null
}

export interface OpenMeteoAir {
  current?: Record<string, number | string>
}

export interface LightningFlash {
  time: number
  lat: number
  lon: number
  energy_j: number
}

export interface LightningFlashes {
  count: number
  flashes: LightningFlash[]
}

export interface LightningSummary {
  count: number
  nearest_km: number | null
  radius_km: number
  minutes: number
}

export function airCurrent(
  lat: number,
  lon: number,
): Promise<Envelope<AirNowObservation[] | OpenMeteoAir>> {
  return apiGet('/air/current', coordParams(lat, lon))
}

export function lightningFlashes(
  west: number,
  south: number,
  east: number,
  north: number,
): Promise<Envelope<LightningFlashes>> {
  return apiGet('/lightning/flashes', {
    west: west.toFixed(2),
    south: south.toFixed(2),
    east: east.toFixed(2),
    north: north.toFixed(2),
    minutes: '60',
  })
}

export function lightningSummary(lat: number, lon: number): Promise<Envelope<LightningSummary>> {
  return apiGet('/lightning/summary', { ...coordParams(lat, lon), radius_km: '100' })
}

/* ---- Water + tides ---- */

export interface GageSite {
  site_id: string
  name?: string
  lat?: number
  lon?: number
  lid?: string | null
  flood_category?: string | null
  values: Record<string, { value?: string; time?: string }>
}

export interface USGSSeriesPayload {
  value?: {
    timeSeries?: {
      variable?: { variableCode?: { value?: string }[]; unit?: { unitCode?: string } }
      values?: { value?: { value?: string; dateTime?: string }[] }[]
    }[]
  }
}

export interface TideStation {
  id: string
  name?: string
  state?: string
  lat?: number
  lon?: number
  distance_km?: number
}

export interface TidePrediction {
  t: string
  v: string
  type?: 'H' | 'L'
}

export function waterGages(
  west: number,
  south: number,
  east: number,
  north: number,
): Promise<Envelope<GageSite[]>> {
  return apiGet('/water/gages', {
    west: west.toFixed(3),
    south: south.toFixed(3),
    east: east.toFixed(3),
    north: north.toFixed(3),
  })
}

export function waterSeries(site: string): Promise<Envelope<USGSSeriesPayload>> {
  return apiGet('/water/series', { site, period: 'P7D' })
}

export function tidesNearest(lat: number, lon: number): Promise<Envelope<TideStation>> {
  return apiGet('/tides/nearest', coordParams(lat, lon))
}

export function tidesStations(): Promise<Envelope<TideStation[]>> {
  return apiGet('/tides/stations')
}

/* ---- History ---- */

export interface NCEIResults {
  results?: { datatype?: string; date?: string; value?: number }[]
}

export interface ArchiveDailyPayload {
  daily?: {
    time?: string[]
    temperature_2m_max?: (number | null)[]
    temperature_2m_min?: (number | null)[]
    precipitation_sum?: (number | null)[]
  }
}

export function historyWeather(
  lat: number,
  lon: number,
  start: string,
  end: string,
): Promise<Envelope<NCEIResults & ArchiveDailyPayload>> {
  return apiGet('/history/weather', { ...coordParams(lat, lon), start, end })
}

export function historyNormals(
  lat: number,
  lon: number,
  start: string,
  end: string,
): Promise<Envelope<NCEIResults>> {
  return apiGet('/history/normals', { ...coordParams(lat, lon), start, end })
}

export interface ThisDayRow {
  date: string
  tmax_c: number | null
  tmin_c: number | null
  precip_mm: number | null
}

export function historyThisDay(lat: number, lon: number): Promise<Envelope<ThisDayRow[]>> {
  return apiGet('/history/this-day', { ...coordParams(lat, lon), years: '5' })
}

/* ---- Fires ---- */

export interface FireHotspot {
  latitude?: string
  longitude?: string
  frp?: string
  confidence?: string
  acq_date?: string
  acq_time?: string
}

export interface FireIncident {
  name?: string
  type?: string
  percent_contained?: number | null
  acres?: number | null
  discovered?: number | null
  state?: string
  lat?: number
  lon?: number
}

export function fireHotspots(
  west: number,
  south: number,
  east: number,
  north: number,
): Promise<Envelope<FireHotspot[]>> {
  return apiGet('/fires/hotspots', {
    west: west.toFixed(2),
    south: south.toFixed(2),
    east: east.toFixed(2),
    north: north.toFixed(2),
  })
}

export function fireIncidents(
  west: number,
  south: number,
  east: number,
  north: number,
): Promise<Envelope<FireIncident[]>> {
  return apiGet('/fires/incidents', {
    west: west.toFixed(2),
    south: south.toFixed(2),
    east: east.toFixed(2),
    north: north.toFixed(2),
  })
}

export function fireAlerts(lat: number, lon: number): Promise<Envelope<AlertCollection>> {
  return apiGet('/fires/alerts', coordParams(lat, lon))
}

export function tidesPredictions(
  station: string,
  interval: 'hilo' | 'h',
): Promise<Envelope<{ predictions?: TidePrediction[] }>> {
  return apiGet('/tides/predictions', { station, days: '2', interval })
}

export function geocodeReverse(lat: number, lon: number): Promise<Envelope<GeocodeResult>> {
  return apiGet('/geocode/reverse', { lat: String(lat), lon: String(lon) })
}
