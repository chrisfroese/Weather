/** Streamflow widget: 7-day discharge chart for the nearest USGS gage,
 * plus any active flood alerts for the location.
 * Data: USGS NWIS iv (chart), NOAA NWPS (flood category), NWS alerts. */

import { useQuery } from '@tanstack/react-query'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { alertsActive, waterGages, waterSeries } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import WidgetFrame from './WidgetFrame'

const LINE = '#38bdf8' // single-series hue; identity carried by the title

function useNearestGage(lat: number, lon: number) {
  return useQuery({
    queryKey: ['water-gages', lat, lon],
    queryFn: async () => {
      const gages = await waterGages(lon - 0.5, lat - 0.5, lon + 0.5, lat + 0.5)
      const withFlow = gages.data.filter((g) => g.values['00060'] && g.lat != null)
      withFlow.sort(
        (a, b) =>
          Math.hypot(a.lat! - lat, (a.lon ?? 0) - lon) -
          Math.hypot(b.lat! - lat, (b.lon ?? 0) - lon),
      )
      return { meta: gages.meta, gage: withFlow[0] ?? null }
    },
    staleTime: 5 * 60 * 1000,
  })
}

export default function StreamflowWidget() {
  const { selected } = useLocationState()
  const nearest = useNearestGage(selected.lat, selected.lon)
  const gage = nearest.data?.gage

  const series = useQuery({
    queryKey: ['water-series', gage?.site_id],
    queryFn: () => waterSeries(gage!.site_id),
    enabled: gage != null,
    staleTime: 5 * 60 * 1000,
  })

  const alerts = useQuery({
    queryKey: ['alerts-active', selected.lat, selected.lon],
    queryFn: () => alertsActive(selected.lat, selected.lon),
    refetchInterval: 5 * 60 * 1000,
  })

  const floodAlerts = (alerts.data?.data.features ?? []).filter((f) =>
    (f.properties.event ?? '').toLowerCase().includes('flood'),
  )

  const points = (() => {
    const ts = series.data?.data.value?.timeSeries?.find(
      (t) => t.variable?.variableCode?.[0]?.value === '00060',
    )
    return (ts?.values?.[0]?.value ?? [])
      .filter((p) => p.value != null && p.dateTime)
      .map((p) => ({ t: new Date(p.dateTime!).getTime(), cfs: Number(p.value) }))
  })()

  return (
    <WidgetFrame
      title={`Streamflow${gage?.name ? ` — ${title(gage.name)}` : ''}`}
      meta={series.data?.meta ?? nearest.data?.meta}
      isLoading={nearest.isLoading || (gage != null && series.isLoading)}
      error={(nearest.error ?? series.error) as Error | null}
    >
      {!gage && !nearest.isLoading && (
        <p className="text-slate-500">No streamflow gage within ~50 km.</p>
      )}
      {gage && points.length > 0 && (
        <div>
          <p className="text-xs text-slate-400">
            Discharge, past 7 days (cfs)
            {gage.flood_category && gage.flood_category !== 'no_flooding'
              ? ` · flood status: ${gage.flood_category}`
              : ''}
          </p>
          <div className="mt-1 h-36">
            <ResponsiveContainer>
              <LineChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(v: number) =>
                    new Date(v).toLocaleDateString(undefined, { weekday: 'short' })
                  }
                  stroke="#475569"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  width={44}
                  stroke="#475569"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  tickFormatter={(v: number) => v.toLocaleString()}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                  labelStyle={{ color: '#94a3b8' }}
                  labelFormatter={(v) => new Date(Number(v)).toLocaleString()}
                  formatter={(value) => [`${Number(value).toLocaleString()} cfs`, 'Discharge']}
                />
                <Line type="monotone" dataKey="cfs" stroke={LINE} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <a
            href={`https://waterdata.usgs.gov/monitoring-location/${gage.site_id}/`}
            className="text-xs text-sky-400 underline"
            rel="noreferrer"
          >
            USGS site {gage.site_id}
          </a>
        </div>
      )}
      {floodAlerts.length > 0 && (
        <div className="mt-2 rounded border border-amber-700 bg-amber-950/40 p-2 text-xs">
          <p className="font-semibold text-amber-300">Flood alerts</p>
          <ul className="mt-1 space-y-0.5 text-amber-200">
            {floodAlerts.map((f, i) => (
              <li key={f.id ?? i}>{f.properties.event}: {f.properties.headline}</li>
            ))}
          </ul>
        </div>
      )}
    </WidgetFrame>
  )
}

/** Shorten ALL-CAPS USGS site names to something readable. */
function title(name: string): string {
  const lower = name.toLowerCase()
  return lower.replace(/(^|[\s(])([a-z])/g, (m) => m.toUpperCase())
}
