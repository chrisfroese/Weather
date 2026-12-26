/** Streamflow widget: 7-day discharge chart for the nearest USGS gage,
 * plus any active flood alerts for the location.
 * Data: USGS NWIS iv (chart), NOAA NWPS (flood category), NWS alerts. */

import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { alertsActive, waterGages, waterSeries } from '../../lib/api'
import type { Place } from '../../lib/location'
import { usePlaceOffset } from '../../hooks/useHourlyForecast'
import { clockTicks, stampDayTime, toWall, wallDayTime, wallWeekday } from '../../lib/placeTime'
import { niceTicks } from '../../lib/ticks'
import {
  COLOR,
  ChartTooltip,
  activeDot,
  axisProps,
  cursorProps,
  directLabel,
  gridProps,
  yAxisProps,
} from '../charts/chartKit'
import WidgetFrame from './WidgetFrame'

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

/** NWPS categories worth showing; others mean "no flooding" or "unknown". */
const FLOOD_CATEGORIES = new Set(['action', 'minor', 'moderate', 'major'])

export default function StreamflowWidget({ place }: { place: Place }) {
  const nearest = useNearestGage(place.lat, place.lon)
  const gage = nearest.data?.gage
  const { offsetMin } = usePlaceOffset(place)

  const series = useQuery({
    queryKey: ['water-series', gage?.site_id],
    queryFn: () => waterSeries(gage!.site_id),
    enabled: gage != null,
    staleTime: 5 * 60 * 1000,
  })

  const alerts = useQuery({
    queryKey: ['alerts-active', place.lat, place.lon],
    queryFn: () => alertsActive(place.lat, place.lon),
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
      .map((p) => ({ t: toWall(Date.parse(p.dateTime!), offsetMin), cfs: Number(p.value) }))
      // USGS marks missing readings with large negative sentinels
      .filter((p) => p.cfs > -99_999)
  })()

  const latest = points.at(-1)
  const peak = points.length > 0 ? points.reduce((m, p) => (p.cfs > m.cfs ? p : m)) : null
  const ticks = niceTicks(Math.min(0, ...points.map((p) => p.cfs)), peak?.cfs ?? 0)
  // a label only helps when the peak stands clear of the usual flow
  const showPeak = peak != null && latest != null && peak.cfs > latest.cfs * 1.25
  const flooding = FLOOD_CATEGORIES.has(gage?.flood_category ?? '')

  return (
    <WidgetFrame
      title="Streamflow"
      subtitle={gage?.name && title(gage.name)}
      meta={series.data?.meta ?? nearest.data?.meta}
      isLoading={nearest.isLoading || (gage != null && series.isLoading)}
      error={(nearest.error ?? series.error) as Error | null}
    >
      {!gage && <p className="text-slate-400">No streamflow gage within about 50 km.</p>}
      {gage && points.length === 0 && (
        <p className="text-slate-400">This gage has no readings from the past 7 days.</p>
      )}
      {gage && latest && (
        <div>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-2xl font-semibold leading-none text-slate-50">
              {latest.cfs.toLocaleString()}
            </span>
            <span>cubic feet per second</span>
            {flooding && (
              <span className="font-medium text-amber-300">
                Flood status: {gage.flood_category}
              </span>
            )}
          </p>
          <div className="mt-2 h-36">
            <ResponsiveContainer>
              <AreaChart data={points} margin={{ top: 16, right: 14, bottom: 0, left: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  ticks={clockTicks(points[0].t, latest.t, 24)}
                  tickFormatter={wallWeekday}
                  height={18}
                  {...axisProps}
                />
                <YAxis
                  width={ticks.some((t) => t >= 1000) ? 46 : 32}
                  domain={[ticks[0], ticks[ticks.length - 1]]}
                  ticks={ticks}
                  tickFormatter={(v: number) => v.toLocaleString()}
                  {...yAxisProps}
                />
                <Tooltip
                  cursor={cursorProps}
                  content={(props) => (
                    <ChartTooltip<(typeof points)[number]>
                      {...(props as object)}
                      describe={(p) => ({
                        title: wallDayTime(p.t),
                        rows: [{ label: 'cfs', value: p.cfs.toLocaleString(), color: COLOR.water }],
                      })}
                    />
                  )}
                />
                <Area
                  type="linear"
                  dataKey="cfs"
                  stroke={COLOR.water}
                  strokeWidth={2}
                  fill={COLOR.water}
                  fillOpacity={0.12}
                  activeDot={activeDot}
                  isAnimationActive={false}
                />
                {showPeak && (
                  <ReferenceDot
                    x={peak.t}
                    y={peak.cfs}
                    {...activeDot}
                    fill={COLOR.water}
                    label={{ value: `Peak ${peak.cfs.toLocaleString()}`, position: 'top', ...directLabel }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <a
            href={`https://waterdata.usgs.gov/monitoring-location/${gage.site_id}/`}
            className="text-xs text-sky-400 underline"
            rel="noreferrer"
          >
            View gage {gage.site_id} at USGS
          </a>
        </div>
      )}
      {floodAlerts.length > 0 && (
        <div className="mt-2 rounded border border-amber-700 bg-amber-950/40 p-2 text-xs">
          <p className="font-semibold text-amber-300">Flood alerts</p>
          <ul className="mt-1 space-y-0.5 text-amber-200">
            {floodAlerts.map((f, i) => (
              <li key={f.id ?? i}>
                {f.properties.event} until {stampDayTime(f.properties.ends ?? f.properties.expires)}
              </li>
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
  return lower
    .replace(/(^|[\s(])([a-z])/g, (m) => m.toUpperCase())
    .replace(/ (At|Near|Above|Below|Of) /g, (m) => m.toLowerCase())
    .replace(/, [A-Z][a-z]\.?$/, (m) => m.toUpperCase())
}
