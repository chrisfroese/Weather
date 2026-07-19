/** /sources — every API used, its operating agency, and attribution,
 * per WMO/agency terms. Kept in sync with backend app/upstream/. */

interface Source {
  domain: string
  api: string
  agency: string
  url: string
  note?: string
}

const SOURCES: Source[] = [
  { domain: 'Weather (current + forecast)', api: 'api.weather.gov', agency: 'NOAA National Weather Service', url: 'https://www.weather.gov/documentation/services-web-api' },
  { domain: 'Watches, warnings, alerts', api: 'NWS Alerts /alerts/active', agency: 'NOAA National Weather Service', url: 'https://www.weather.gov/documentation/services-web-alerts' },
  { domain: 'Weather fallback / international', api: 'Open-Meteo forecast API', agency: 'Open-Meteo (re-serves NOAA/DWD/ECMWF/Météo-France models)', url: 'https://open-meteo.com/en/docs', note: 'Re-distribution layer; values verifiable against upstream agencies.' },
  { domain: 'Historical weather / climate', api: 'NCEI Climate Data Online v2', agency: 'NOAA National Centers for Environmental Information', url: 'https://www.ncdc.noaa.gov/cdo-web/webservices/v2' },
  { domain: 'Historical weather fallback', api: 'Open-Meteo archive (ERA5)', agency: 'Open-Meteo / ECMWF ERA5 reanalysis', url: 'https://open-meteo.com/en/docs/historical-weather-api' },
  { domain: 'Air quality (real-time)', api: 'AirNow API', agency: 'U.S. EPA (with NOAA, NPS, state/local agencies)', url: 'https://docs.airnowapi.org/', note: 'Preliminary values, not for regulatory use.' },
  { domain: 'Air quality (verified historical)', api: 'AQS Data API', agency: 'U.S. EPA Air Quality System', url: 'https://aqs.epa.gov/aqsweb/documents/data_api.html' },
  { domain: 'Air quality fallback', api: 'Open-Meteo air quality (CAMS)', agency: 'Open-Meteo / Copernicus CAMS', url: 'https://open-meteo.com/en/docs/air-quality-api' },
  { domain: 'UV index', api: 'Envirofacts UV', agency: 'U.S. EPA (joint EPA/NOAA product)', url: 'https://www.epa.gov/enviro/web-services' },
  { domain: 'Astronomy (sun/moon/phase)', api: 'Astronomical Applications API v4', agency: 'U.S. Naval Observatory', url: 'https://aa.usno.navy.mil/data/api', note: 'Client-side NOAA GML solar math used as fallback during USNO outages.' },
  { domain: 'Rivers & streamflow', api: 'USGS Water Services (NWIS)', agency: 'U.S. Geological Survey', url: 'https://waterservices.usgs.gov/' },
  { domain: 'River forecasts & flood status', api: 'National Water Prediction Service', agency: 'NOAA National Weather Service', url: 'https://water.noaa.gov/about/api' },
  { domain: 'Tides & coastal water levels', api: 'CO-OPS Tides & Currents API', agency: 'NOAA Center for Operational Oceanographic Products and Services', url: 'https://api.tidesandcurrents.noaa.gov/api/prod/' },
  { domain: 'Space weather', api: 'SWPC JSON products', agency: 'NOAA Space Weather Prediction Center', url: 'https://www.swpc.noaa.gov/content/data-access' },
  { domain: 'Lightning', api: 'GOES GLM L2 (GLM-L2-LCFA) via NODD S3', agency: 'NOAA / NASA GOES-R Geostationary Lightning Mapper', url: 'https://registry.opendata.aws/collab/noaa/', note: 'Optical satellite detections; lower point accuracy than ground networks, not for safety-critical use.' },
  { domain: 'Fire hotspots', api: 'FIRMS area API (VIIRS)', agency: 'NASA Fire Information for Resource Management System', url: 'https://firms.modaps.eosdis.nasa.gov/api/area/', note: 'We agree not to represent FIRMS data as fire perimeter truth; detections are satellite hotspots.' },
  { domain: 'Fire incidents', api: 'WFIGS current incidents (ArcGIS)', agency: 'National Interagency Fire Center', url: 'https://data-nifc.opendata.arcgis.com/' },
  { domain: 'Geocoding', api: 'Nominatim', agency: 'OpenStreetMap Foundation', url: 'https://nominatim.org/', note: 'Geocoding © OpenStreetMap contributors (ODbL).' },
  { domain: 'Basemap', api: 'OpenFreeMap (liberty style)', agency: 'OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors', url: 'https://openfreemap.org' },
  { domain: 'Local sensors', api: 'User-configured endpoints', agency: 'You (see /admin)', url: '/admin', note: 'Polled server-side; secrets encrypted at rest.' },
]

export default function Sources() {
  return (
    <main className="mx-auto max-w-4xl p-6">
      <h2 className="text-xl font-semibold">Data sources & attribution</h2>
      <p className="mt-2 text-sm text-slate-400">
        Every API this app uses, with its operating agency and documentation. All data is fetched
        from documented public APIs through a server-side cache that respects each provider's rate
        limits; when a source is unreachable, the last cached data is shown with a "cached from"
        badge.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th scope="col" className="py-2 pr-3 font-normal">Domain</th>
              <th scope="col" className="pr-3 font-normal">API</th>
              <th scope="col" className="font-normal">Agency / attribution</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {SOURCES.map((source) => (
              <tr key={source.api} className="align-top text-slate-300">
                <td className="py-2 pr-3">{source.domain}</td>
                <td className="pr-3">
                  <a href={source.url} className="text-sky-400 underline" rel="noreferrer">
                    {source.api}
                  </a>
                </td>
                <td>
                  {source.agency}
                  {source.note && <p className="text-xs text-slate-500">{source.note}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        NWS requests identify this app via User-Agent per api.weather.gov policy. Nominatim usage
        follows the OSMF usage policy (max 1 request/s, identified client). Rate limits enforced
        server-side as hard caps: NWS ~1/30s per resource, NCEI 5/s &amp; 10k/day, AirNow 500/hr,
        Open-Meteo 10k/day.
      </p>
    </main>
  )
}
