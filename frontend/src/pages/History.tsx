/** Historical comparison view: pick a date range, see observed daily
 * temperatures charted against long-term normals and, when the range
 * touches the forecast window, upcoming NWS forecast highs/lows (dashed).
 * Data: NCEI GHCND (token) or Open-Meteo ERA5; NCEI NORMAL_DLY; NWS. */

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  COLOR,
  ChartTooltip,
  activeDot,
  axisProps,
  cursorProps,
  gridProps,
  yAxisProps,
  type TooltipRow,
} from '../components/charts/chartKit'
import { historyNormals, historyWeather, weatherForecast } from '../lib/api'
import { fromArchive, fromNCEI, mergeForecast, mergeNormals, type DailyRow } from '../lib/history'
import { niceTicks } from '../lib/ticks'
import { useLocationState } from '../context/LocationContext'

const isoDaysAgo = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  // en-CA formats as YYYY-MM-DD, in local time (toISOString would be UTC)
  return d.toLocaleDateString('en-CA')
}

const PRESETS = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
]

type NumericField = Exclude<keyof DailyRow, 'date'>

/** Temperature series in legend order; only those with data are drawn. */
const TEMP_SERIES: { key: NumericField; name: string; color: string; dashed?: boolean }[] = [
  { key: 'tmaxF', name: 'High', color: COLOR.temp },
  { key: 'tminF', name: 'Low', color: COLOR.low },
  { key: 'forecastTmaxF', name: 'Forecast high', color: COLOR.temp, dashed: true },
  { key: 'forecastTminF', name: 'Forecast low', color: COLOR.low, dashed: true },
]

const monthDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const fullDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

const degrees = (v: number | undefined) => (v == null ? '–' : `${Math.round(v)}°`)

const normalRange = (r: DailyRow): [number, number] | undefined =>
  r.normalTminF != null && r.normalTmaxF != null ? [r.normalTminF, r.normalTmaxF] : undefined

function describeTemps(r: DailyRow): { title: string; rows: TooltipRow[] } {
  const rows: TooltipRow[] = TEMP_SERIES.filter((s) => r[s.key] != null).map((s) => ({
    label: s.name.toLowerCase(),
    value: `${Math.round(r[s.key]!)}°F`,
    color: s.color,
    dashed: s.dashed,
  }))
  const normal = normalRange(r)
  if (normal) {
    rows.push({ label: 'normal', value: `${Math.round(normal[0])}–${Math.round(normal[1])}°F` })
  }
  return { title: fullDate(r.date), rows }
}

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
    // changing dates keeps the old chart (dimmed) until the new one arrives;
    // changing place must not show another place's data
    placeholderData: (previous, query) =>
      query?.queryKey[1] === selected.lat && query.queryKey[2] === selected.lon
        ? previous
        : undefined,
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

  const series = TEMP_SERIES.filter((s) => rows.some((r) => r[s.key] != null))
  const hasNormals = rows.some((r) => normalRange(r))
  const hasObserved = rows.some((r) => r.tmaxF != null || r.tminF != null)
  const wetDays = rows.filter((r) => (r.precipMm ?? 0) > 0).length
  const totalPrecip = rows.reduce((sum, r) => sum + (r.precipMm ?? 0), 0)
  const hasPrecip = rows.some((r) => r.precipMm != null)

  const temps = rows
    .flatMap((r) => [...TEMP_SERIES.map((s) => r[s.key]), ...(normalRange(r) ?? [])])
    .filter((v) => v != null)
  const tempTicks = niceTicks(Math.min(...temps), Math.max(...temps), 5)
  const precipTicks = niceTicks(0, Math.max(1, ...rows.map((r) => r.precipMm ?? 0)), 3)
  const today = isoDaysAgo(0)
  const showToday = rows.some((r) => r.date === today) && rows.at(-1)?.date !== today
  const station = weather.data?.meta.station

  // both charts use band scales so a day lines up vertically between them
  const dateAxis = {
    dataKey: 'date',
    scale: 'band',
    tickFormatter: monthDay,
    minTickGap: 32,
    height: 20,
    ...axisProps,
  } as const
  const margin = { top: 16, right: 8, bottom: 0, left: 0 }

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6">
      <h2 className="text-xl font-semibold text-slate-50">Weather history for {selected.name}</h2>

      <form
        className="mt-3 flex flex-wrap items-end gap-3 text-sm"
        onSubmit={(e) => e.preventDefault()}
      >
        <div role="group" aria-label="Date range presets" className="flex gap-1">
          {PRESETS.map(({ label, days }) => {
            const active = start === isoDaysAgo(days) && end === today
            return (
              <button
                key={days}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStart(isoDaysAgo(days))
                  setEnd(today)
                }}
                className={`rounded border px-2.5 py-1 ${active ? 'border-sky-500 bg-sky-950 text-sky-100' : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Start date</span>
          <input
            type="date"
            value={start}
            max={end}
            onChange={(e) => setStart(e.target.value)}
            className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-slate-100 [color-scheme:dark]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">End date</span>
          <input
            type="date"
            value={end}
            min={start}
            onChange={(e) => setEnd(e.target.value)}
            className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-slate-100 [color-scheme:dark]"
          />
        </label>
        {!validRange && (
          <p role="alert" className="text-amber-400">
            Start date must be on or before the end date.
          </p>
        )}
      </form>

      {weather.isLoading && <p className="mt-6 animate-pulse text-slate-400">Loading history…</p>}
      {weather.error != null && (
        <p role="alert" className="mt-6 text-amber-400">
          History unavailable: {(weather.error as Error).message}
        </p>
      )}

      {rows.length > 0 && (
        <div className={`transition-opacity ${weather.isPlaceholderData ? 'opacity-50' : ''}`}>
          {!hasObserved && (
            <p role="status" className="mt-4 rounded border border-amber-800 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
              {station ?? 'The nearest station'} has no temperature records for these dates, so only
              the forecast is shown. Try an earlier range or another location.
            </p>
          )}

          <section
            aria-label="Daily temperatures"
            className="mt-4 rounded-lg border border-slate-800 bg-slate-900 p-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="text-sm font-semibold text-slate-100">Daily high and low, °F</h3>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                {series.map((s) => (
                  <li key={s.key} className="flex items-center gap-1.5">
                    <svg width="16" height="2" aria-hidden="true">
                      <line
                        x2="16"
                        y1="1"
                        y2="1"
                        stroke={s.color}
                        strokeWidth="2"
                        strokeDasharray={s.dashed ? '4 2' : undefined}
                      />
                    </svg>
                    {s.name}
                  </li>
                ))}
                {hasNormals && (
                  <li className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-2.5 w-4 rounded-sm bg-slate-600/60" />
                    Normal range
                  </li>
                )}
              </ul>
            </div>
            {normals.error != null && (
              <p className="text-xs text-slate-400">
                Set NCEI_CDO_TOKEN in .env to compare with long-term normals.
              </p>
            )}
            <div className="mt-1 h-72">
              <ResponsiveContainer>
                <ComposedChart data={rows} margin={margin} syncId="history">
                  <CartesianGrid {...gridProps} />
                  <XAxis {...dateAxis} />
                  <YAxis
                    width={36}
                    domain={[tempTicks[0], tempTicks[tempTicks.length - 1]]}
                    ticks={tempTicks}
                    {...yAxisProps}
                  />
                  <Tooltip
                    cursor={cursorProps}
                    content={(props) => (
                      <ChartTooltip<DailyRow> {...(props as object)} describe={describeTemps} />
                    )}
                  />
                  {hasNormals && (
                    <Area
                      dataKey={normalRange}
                      stroke="none"
                      fill={COLOR.axis}
                      fillOpacity={0.45}
                      activeDot={false}
                      isAnimationActive={false}
                    />
                  )}
                  {showToday && (
                    <ReferenceLine
                      x={today}
                      stroke={COLOR.muted}
                      strokeWidth={1.5}
                      label={{ value: 'Today', position: 'top', fill: COLOR.ink, fontSize: 11 }}
                    />
                  )}
                  {series.map((s) => (
                    <Line
                      key={s.key}
                      dataKey={s.key}
                      stroke={s.color}
                      strokeWidth={2}
                      strokeDasharray={s.dashed ? '5 4' : undefined}
                      dot={false}
                      activeDot={activeDot}
                      isAnimationActive={false}
                    />
                  ))}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section
            aria-label="Daily precipitation"
            className="mt-3 rounded-lg border border-slate-800 bg-slate-900 p-3"
          >
            <h3 className="text-sm font-semibold text-slate-100">Daily precipitation, mm</h3>
            {hasPrecip ? (
              <>
                <p className="text-xs text-slate-400">
                  {totalPrecip.toFixed(1)} mm in total over {wetDays} wet{' '}
                  {wetDays === 1 ? 'day' : 'days'}
                </p>
                <div className="mt-1 h-40">
                  <ResponsiveContainer>
                    <BarChart data={rows} margin={margin} syncId="history">
                      <CartesianGrid {...gridProps} />
                      <XAxis {...dateAxis} />
                      <YAxis
                        width={36}
                        domain={[0, precipTicks[precipTicks.length - 1]]}
                        ticks={precipTicks}
                        {...yAxisProps}
                      />
                      <Tooltip
                        cursor={{ fill: COLOR.grid }}
                        content={(props) => (
                          <ChartTooltip<DailyRow>
                            {...(props as object)}
                            describe={(r) => ({
                              title: fullDate(r.date),
                              rows: [
                                {
                                  label: 'precipitation',
                                  value: r.precipMm == null ? 'No record' : `${r.precipMm.toFixed(1)} mm`,
                                  color: COLOR.precip,
                                },
                              ],
                            })}
                          />
                        )}
                      />
                      <Bar
                        dataKey="precipMm"
                        fill={COLOR.precip}
                        maxBarSize={20}
                        radius={rows.length > 120 ? 0 : [3, 3, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-400">
                No precipitation records for these dates.
              </p>
            )}
          </section>

          <details className="mt-3 rounded-lg border border-slate-800 bg-slate-900 p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-slate-100">View as table</summary>
            <div className="mt-2 max-h-96 overflow-auto">
              <table className="w-full min-w-md text-right tabular-nums">
                <thead className="sticky top-0 bg-slate-900 text-xs text-slate-400">
                  <tr>
                    <th scope="col" className="py-1 text-left font-normal">Date</th>
                    <th scope="col" className="font-normal">High</th>
                    <th scope="col" className="font-normal">Low</th>
                    <th scope="col" className="font-normal">Forecast</th>
                    {hasNormals && <th scope="col" className="font-normal">Normal</th>}
                    <th scope="col" className="font-normal">Precip, mm</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.date} className="border-t border-slate-800">
                      <th scope="row" className="py-1 text-left font-normal">{fullDate(r.date)}</th>
                      <td>{degrees(r.tmaxF)}</td>
                      <td>{degrees(r.tminF)}</td>
                      <td>
                        {r.forecastTmaxF == null && r.forecastTminF == null
                          ? '–'
                          : `${degrees(r.forecastTmaxF)} / ${degrees(r.forecastTminF)}`}
                      </td>
                      {hasNormals && (
                        <td>
                          {degrees(r.normalTmaxF)} / {degrees(r.normalTminF)}
                        </td>
                      )}
                      <td>{r.precipMm == null ? '–' : r.precipMm.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <p className="mt-3 text-xs text-slate-400">
            {weather.data?.meta.source === 'ncei'
              ? `NOAA NCEI daily summaries${station ? `, station ${station}` : ''}.`
              : 'Open-Meteo ERA5 reanalysis (modeled for this location, not a station record).'}{' '}
            Forecast from the National Weather Service.
          </p>
        </div>
      )}
    </main>
  )
}
