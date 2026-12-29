/** Tide widget: today and tomorrow's predicted tide curve + next high/low table for the
 * nearest CO-OPS station. Data: NOAA CO-OPS Tides & Currents. */

import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { tidesNearest, tidesPredictions } from '../../lib/api'
import type { Place } from '../../lib/location'
import { usePlaceOffset } from '../../hooks/useHourlyForecast'
import { clockTicks, hourOrDay, nightSpans, parseWall, toWall, wallDayTime } from '../../lib/placeTime'
import { niceTicks } from '../../lib/ticks'
import {
  BEHIND,
  COLOR,
  ChartTooltip,
  activeDot,
  axisProps,
  cursorProps,
  gridProps,
  yAxisProps,
} from '../charts/chartKit'
import WidgetFrame from './WidgetFrame'

export default function TideWidget({ place }: { place: Place }) {
  const { offsetMin } = usePlaceOffset(place)
  const station = useQuery({
    queryKey: ['tide-station', place.lat, place.lon],
    queryFn: () => tidesNearest(place.lat, place.lon),
    staleTime: 60 * 60 * 1000,
    retry: false,
  })
  const stationId = station.data?.data.id

  const curve = useQuery({
    queryKey: ['tide-curve', stationId],
    queryFn: () => tidesPredictions(stationId!, 'h'),
    enabled: stationId != null,
    staleTime: 30 * 60 * 1000,
  })
  const hilo = useQuery({
    queryKey: ['tide-hilo', stationId],
    queryFn: () => tidesPredictions(stationId!, 'hilo'),
    enabled: stationId != null,
    staleTime: 30 * 60 * 1000,
  })

  const inland = station.error != null
  const hiloPoints = (hilo.data?.data.predictions ?? []).map((p) => ({
    t: parseWall(p.t),
    ft: Number(p.v),
    type: p.type,
  }))
  // hourly samples miss the exact turning points, so merge the highs and lows in
  const points = [
    ...(curve.data?.data.predictions ?? []).map((p) => ({ t: parseWall(p.t), ft: Number(p.v) })),
    ...hiloPoints,
  ].sort((a, b) => a.t - b.t)

  const now = toWall(Date.now(), offsetMin)
  const upcoming = hiloPoints.filter((p) => p.t > now).slice(0, 4)
  const start = points[0]?.t ?? now
  const end = points.at(-1)?.t ?? now
  const ticks = niceTicks(Math.min(...points.map((p) => p.ft)), Math.max(...points.map((p) => p.ft)))
  const nights = nightSpans(start - offsetMin * 60_000, end - offsetMin * 60_000, place.lat, place.lon)

  return (
    <WidgetFrame
      title="Tides"
      subtitle={
        station.data &&
        `${station.data.data.name ?? 'Nearest station'}, ${Math.round(station.data.data.distance_km ?? 0)} km away`
      }
      meta={curve.data?.meta ?? station.data?.meta}
      isLoading={station.isLoading || (stationId != null && curve.isLoading)}
      error={inland ? null : ((curve.error ?? hilo.error) as Error | null)}
    >
      {inland && <p className="text-slate-400">No tide station within 300 km.</p>}
      {points.length > 0 && (
        <div>
          {upcoming[0] && (
            <p>
              <span className="font-medium text-slate-50">
                {upcoming[0].type === 'H' ? 'Rising' : 'Falling'}
              </span>{' '}
              until {wallDayTime(upcoming[0].t)}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-400">Predicted level, feet above mean low water</p>
          <div className="mt-1 h-36">
            <ResponsiveContainer>
              <AreaChart data={points} margin={{ top: 16, right: 14, bottom: 0, left: 0 }}>
                {nights.map((n) => (
                  <ReferenceArea
                    key={n.from}
                    x1={toWall(n.from, offsetMin)}
                    x2={toWall(n.to, offsetMin)}
                    fill={COLOR.night}
                    fillOpacity={0.55}
                    zIndex={BEHIND}
                  />
                ))}
                <CartesianGrid {...gridProps} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={[start, end]}
                  ticks={clockTicks(start, end, 12)}
                  tickFormatter={hourOrDay}
                  height={18}
                  {...axisProps}
                />
                <YAxis
                  width={32}
                  domain={[ticks[0], ticks[ticks.length - 1]]}
                  ticks={ticks}
                  {...yAxisProps}
                />
                <Tooltip
                  cursor={cursorProps}
                  content={(props) => (
                    <ChartTooltip<(typeof points)[number] & { type?: 'H' | 'L' }>
                      {...(props as object)}
                      describe={(p) => ({
                        title: wallDayTime(p.t),
                        rows: [
                          {
                            label: p.type === 'H' ? 'high tide' : p.type === 'L' ? 'low tide' : 'predicted',
                            value: `${p.ft.toFixed(1)} ft`,
                            color: COLOR.water,
                          },
                        ],
                      })}
                    />
                  )}
                />
                <Area
                  type="monotone"
                  dataKey="ft"
                  baseValue={ticks[0]}
                  stroke={COLOR.water}
                  strokeWidth={2}
                  fill={COLOR.water}
                  fillOpacity={0.12}
                  activeDot={activeDot}
                  isAnimationActive={false}
                />
                <ReferenceLine
                  x={now}
                  stroke={COLOR.ink}
                  strokeWidth={1.5}
                  label={{ value: 'Now', position: 'top', fill: COLOR.ink, fontSize: 11 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <table className="mt-2 w-full tabular-nums">
            <caption className="sr-only">Upcoming high and low tides</caption>
            <tbody>
              {upcoming.map((p) => (
                <tr key={p.t}>
                  <th scope="row" className="py-0.5 text-left font-medium">
                    {p.type === 'H' ? 'High' : 'Low'}
                  </th>
                  <td className="text-slate-300">{wallDayTime(p.t)}</td>
                  <td className="text-right">{p.ft.toFixed(1)} ft</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetFrame>
  )
}
