/** Historical comparison view: pick a date range, see observed daily
 * temperatures charted against long-term normals and, when the range
 * touches the forecast window, upcoming NWS forecast highs/lows (dashed).
 * Data: NCEI GHCND (token) or Open-Meteo ERA5; NCEI NORMAL_DLY; NWS. */

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { historyNormals, historyWeather, weatherForecast } from '../lib/api'
import { fromArchive, fromNCEI, mergeForecast, mergeNormals } from '../lib/history'
import { useLocationState } from '../context/LocationContext'

// series hues: high=orange, low=sky (strong CVD separation); normals in gray
const HIGH = '#f97316'
const LOW = '#38bdf8'
const NORMAL = '#94a3b8'

const isoDaysAgo = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

const axisProps = {
  stroke: '#475569',
  tick: { fill: '#94a3b8', fontSize: 11 },
  tickLine: false,
} as const

const tooltipStyle = {
  contentStyle: {
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: 6,
    fontSize: 12,
  },
  labelStyle: { color: '#94a3b8' },
} as const

export default function History() {
  const { selected } = useLocationState()
  const [start, setStart] = useState(() => isoDaysAgo(30))
  const [end, setEnd] = useState(() => isoDaysAgo(0))
  const validRange = start <= end

  const weather = useQuery({
    queryKey: ['history-weather', selected.lat, selected.lon, start, end],
    queryFn: () => historyWeather(selected.lat, selected.lon, start, end),
    enabled: validRange,
    staleTime: 24 * 60 * 60 * 1000,
  })
  const normals = useQuery({
    queryKey: ['history-normals', selected.lat, selected.lon, start, end],
    queryFn: () => historyNormals(selected.lat, selected.lon, start, end),
    enabled: validRange,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  })
  const includesForecastWindow = end >= isoDaysAgo(0)
  const forecast = useQuery({
    queryKey: ['weather-forecast', selected.lat, selected.lon],
    queryFn: () => weatherForecast(selected.lat, selected.lon),
    enabled: includesForecastWindow,
    staleTime: 30 * 60 * 1000,
  })

  const rows = useMemo(() => {
    if (!weather.data) return []
    let result = weather.data.data.results
      ? fromNCEI(weather.data.data.results)
      : fromArchive(weather.data.data.daily ?? {})
    if (normals.data?.data.results?.length) {
      result = mergeNormals(result, normals.data.data.results)
    }
    if (includesForecastWindow && forecast.data?.data.properties?.periods) {
      result = mergeForecast(result, forecast.data.data.properties.periods)
    }
    return result
  }, [weather.data, normals.data, forecast.data, includesForecastWindow])

  const monthDay = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h2 className="text-xl font-semibold">Historical comparison — {selected.name}</h2>

      <form
        className="mt-3 flex flex-wrap items-end gap-3 text-sm"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Start date</span>
          <input
            type="date"
            value={start}
            max={end}
            onChange={(e) => setStart(e.target.value)}
            className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">End date</span>
          <input
            type="date"
            value={end}
            min={start}
            onChange={(e) => setEnd(e.target.value)}
            className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-slate-100"
          />
        </label>
        {!validRange && (
          <p role="alert" className="text-amber-400">
            Start date must be on or before the end date.
          </p>
        )}
      </form>

      {weather.isLoading && <p className="mt-6 animate-pulse text-slate-500">Loading history…</p>}
      {weather.error != null && (
        <p role="alert" className="mt-6 text-amber-400">
          History unavailable: {(weather.error as Error).message}
        </p>
      )}

      {rows.length > 0 && (
        <>
          <section aria-label="Daily temperatures" className="mt-6">
            <h3 className="text-sm font-semibold text-slate-300">
              Daily high / low (°F)
              {weather.data?.meta.station ? ` — station: ${weather.data.meta.station}` : ''}
            </h3>
            {normals.error != null && (
              <p className="text-xs text-slate-500">
                Long-term normals need a free NCEI token (NCEI_CDO_TOKEN in .env).
              </p>
            )}
            <div className="mt-2 h-72">
              <ResponsiveContainer>
                <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={monthDay} {...axisProps} />
                  <YAxis width={36} {...axisProps} />
                  <Tooltip
                    {...tooltipStyle}
                    labelFormatter={(v) => monthDay(String(v))}
                    formatter={(value, name) => [`${Math.round(Number(value))}°F`, String(name)]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line name="High" dataKey="tmaxF" stroke={HIGH} strokeWidth={2} dot={false} />
                  <Line name="Low" dataKey="tminF" stroke={LOW} strokeWidth={2} dot={false} />
                  <Line
                    name="Normal high"
                    dataKey="normalTmaxF"
                    stroke={NORMAL}
                    strokeWidth={1}
                    dot={false}
                  />
                  <Line
                    name="Normal low"
                    dataKey="normalTminF"
                    stroke={NORMAL}
                    strokeWidth={1}
                    strokeDasharray="2 3"
                    dot={false}
                  />
                  <Line
                    name="Forecast high"
                    dataKey="forecastTmaxF"
                    stroke={HIGH}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3 }}
                  />
                  <Line
                    name="Forecast low"
                    dataKey="forecastTminF"
                    stroke={LOW}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section aria-label="Daily precipitation" className="mt-6">
            <h3 className="text-sm font-semibold text-slate-300">Daily precipitation (mm)</h3>
            <div className="mt-2 h-40">
              <ResponsiveContainer>
                <BarChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={monthDay} {...axisProps} />
                  <YAxis width={36} {...axisProps} />
                  <Tooltip
                    {...tooltipStyle}
                    labelFormatter={(v) => monthDay(String(v))}
                    formatter={(value) => [`${Number(value).toFixed(1)} mm`, 'Precipitation']}
                  />
                  <Bar dataKey="precipMm" fill={LOW} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <p className="mt-4 text-xs text-slate-500">
            Source:{' '}
            {weather.data?.meta.source === 'ncei'
              ? 'NOAA NCEI Climate Data Online (GHCND daily summaries)'
              : 'Open-Meteo ERA5 reanalysis (keyless fallback — set NCEI_CDO_TOKEN for station records)'}
            . Forecast overlay: NOAA/NWS.
          </p>
        </>
      )}
    </main>
  )
}
