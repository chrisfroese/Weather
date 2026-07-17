/** Data source and attribution page. Grows into the full /sources catalog in Phase 12. */

const SOURCES: { name: string; agency: string; url: string }[] = [
  { name: 'Weather & alerts', agency: 'NOAA National Weather Service', url: 'https://api.weather.gov' },
  { name: 'Forecast fallback', agency: 'Open-Meteo (national model re-distribution)', url: 'https://open-meteo.com' },
  { name: 'Historical climate', agency: 'NOAA NCEI Climate Data Online', url: 'https://www.ncdc.noaa.gov/cdo-web/webservices/v2' },
  { name: 'Air quality', agency: 'EPA AirNow / AQS', url: 'https://docs.airnowapi.org/' },
  { name: 'UV index', agency: 'EPA Envirofacts (EPA/NOAA)', url: 'https://www.epa.gov/enviro/web-services' },
  { name: 'Astronomy', agency: 'U.S. Naval Observatory', url: 'https://aa.usno.navy.mil/data/api' },
  { name: 'Rivers & streams', agency: 'USGS Water Services / NOAA NWPS', url: 'https://waterservices.usgs.gov/' },
  { name: 'Tides', agency: 'NOAA CO-OPS Tides & Currents', url: 'https://api.tidesandcurrents.noaa.gov/api/prod/' },
  { name: 'Space weather', agency: 'NOAA Space Weather Prediction Center', url: 'https://www.swpc.noaa.gov/' },
  { name: 'Active fires', agency: 'NASA FIRMS', url: 'https://firms.modaps.eosdis.nasa.gov/' },
  { name: 'Geocoding', agency: '© OpenStreetMap contributors (Nominatim)', url: 'https://www.openstreetmap.org/copyright' },
  { name: 'Basemap', agency: 'OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors', url: 'https://openfreemap.org' },
]

export default function Sources() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h2 className="text-xl font-semibold">Data sources & attribution</h2>
      <p className="mt-2 text-sm text-slate-400">
        Every data source used by this app, with its operating agency. All data is fetched from
        documented public APIs and cached server-side.
      </p>
      <ul className="mt-4 divide-y divide-slate-800">
        {SOURCES.map((s) => (
          <li key={s.name} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
            <span className="font-medium">{s.name}</span>
            <a href={s.url} className="text-sm text-sky-400 underline" rel="noreferrer">
              {s.agency}
            </a>
          </li>
        ))}
      </ul>
    </main>
  )
}
