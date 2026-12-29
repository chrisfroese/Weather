/** Wind: next 24 h of sustained speed (solid) and gusts (dashed) on one mph
 * axis, with this hour's values as the headline. Night hours are shaded.
 * Data: NWS gridpoint forecast, Open-Meteo fallback. */

import { useQuery } from '@tanstack/react-query'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { usePlaceOffset } from '../../hooks/useHourlyForecast'
import { weatherWind } from '../../lib/api'
import type { Place } from '../../lib/location'
import { clockTicks, hourOrDay, nightSpans, toWall, wallDayTime } from '../../lib/placeTime'
import { niceTicks } from '../../lib/ticks'
import { compass, kmhToMph } from '../../lib/units'
import {
  BEHIND,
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

const GUST_DASH = '4 3'

function LegendKey({ label, dash }: { label: string; dash?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="18" height="2" aria-hidden="true">
        <line x2="18" y1="1" y2="1" stroke={COLOR.wind} strokeWidth="2" strokeDasharray={dash} />
      </svg>
      {label}
    </span>
  )
}

export default function WindWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-wind', place.lat, place.lon],
    queryFn: () => weatherWind(place.lat, place.lon),
    refetchInterval: 30 * 60 * 1000,
  })
  const { offsetMin: nwsOffset } = usePlaceOffset(place)
  const offsetMin = data?.data.utc_offset_min ?? nwsOffset

  const points = (data?.data.hours ?? []).map((h) => {
    const utc = Date.parse(h.time)
    return {
      utc,
      t: toWall(utc, offsetMin),
      speed: Math.round(kmhToMph(h.speed_kmh)),
      gust: h.gust_kmh == null ? null : Math.round(kmhToMph(h.gust_kmh)),
      from: h.direction_deg == null ? null : compass(h.direction_deg),
    }
  })

  const frame = {
    title: 'Wind & gusts',
    meta: data?.meta,
    isLoading,
    error: error as Error | null,
  }
  if (points.length === 0) {
    return (
      <WidgetFrame {...frame}>
        <p className="text-slate-400">No wind forecast for this location.</p>
      </WidgetFrame>
    )
  }

  const first = points[0]
  const last = points[points.length - 1]
  const gusts = points.flatMap((p) => (p.gust == null ? [] : [{ t: p.t, gust: p.gust }]))
  const peak = gusts.length > 0 ? gusts.reduce((a, b) => (b.gust > a.gust ? b : a)) : null
  const top = Math.max(peak?.gust ?? 0, ...points.map((p) => p.speed))
  // at least 0–10, so a calm day doesn't look dramatic
  const speedTicks = niceTicks(0, Math.max(top, 10))
  const nights = nightSpans(first.utc, last.utc, place.lat, place.lon).map((n) => ({
    from: toWall(n.from, offsetMin),
    to: toWall(n.to, offsetMin),
  }))

  return (
    <WidgetFrame {...frame} subtitle="Forecast for the next 24 hours, mph">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-2xl font-semibold leading-none text-slate-50">{first.speed} mph</span>
        {first.from && first.speed > 0 && <span className="font-medium">from {first.from}</span>}
        <span className="text-slate-400">
          {first.gust == null ? 'this hour' : `gusts to ${first.gust} mph this hour`}
        </span>
      </p>
      <p className="mt-2 flex gap-4 text-xs text-slate-400">
        <LegendKey label="Wind" />
        {peak && <LegendKey label="Gusts" dash={GUST_DASH} />}
      </p>
      <div className="h-36">
        <ResponsiveContainer>
          <LineChart data={points} margin={{ top: 22, right: 14, bottom: 0, left: 0 }}>
            {nights.map((n) => (
              <ReferenceArea key={n.from} x1={n.from} x2={n.to} fill={COLOR.night} fillOpacity={0.55} zIndex={BEHIND} />
            ))}
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="t" type="number" domain={[first.t, last.t]} ticks={clockTicks(first.t, last.t, 6)} tickFormatter={hourOrDay} height={18} {...axisProps} />
            <YAxis width={32} domain={[0, speedTicks[speedTicks.length - 1]]} ticks={speedTicks} {...yAxisProps} />
            <Tooltip
              cursor={cursorProps}
              content={(props) => (
                <ChartTooltip<(typeof points)[number]>
                  {...(props as object)}
                  describe={(p) => ({
                    title: wallDayTime(p.t),
                    rows: [
                      ...(p.gust == null
                        ? []
                        : [{ label: 'gusts', value: `${p.gust} mph`, color: COLOR.wind, dashed: true }]),
                      {
                        label: p.from && p.speed > 0 ? `wind from ${p.from}` : 'wind',
                        value: `${p.speed} mph`,
                        color: COLOR.wind,
                      },
                    ],
                  })}
                />
              )}
            />
            <Line type="monotone" dataKey="gust" stroke={COLOR.wind} strokeWidth={2} strokeDasharray={GUST_DASH} dot={false} activeDot={activeDot} isAnimationActive={false} />
            <Line type="monotone" dataKey="speed" stroke={COLOR.wind} strokeWidth={2} dot={false} activeDot={activeDot} isAnimationActive={false} />
            {peak && peak.gust > 0 && (
              <ReferenceDot
                x={peak.t}
                y={peak.gust}
                {...activeDot}
                fill={COLOR.wind}
                label={{ value: `${peak.gust}`, position: 'top', ...directLabel }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </WidgetFrame>
  )
}
