/** Hourly forecast: next 24 h of temperature with the chance of
 * precipitation in its own strip below, on a shared time axis. Night hours are
 * shaded. Data: NWS gridpoint hourly forecast (the Open-Meteo hourly fallback
 * shape is not charted; NWS covers all U.S. locations). */

import {
  Bar,
  BarChart,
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
import { useHourlyForecast, usePlaceOffset } from '../../hooks/useHourlyForecast'
import type { Place } from '../../lib/location'
import { clockTicks, hourOrDay, nightSpans, toWall, wallDayTime } from '../../lib/placeTime'
import { niceTicks } from '../../lib/ticks'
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

const HALF_HOUR = 1_800_000
const MARGIN = { top: 22, right: 14, bottom: 0, left: 0 }

export default function HourlyForecastWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useHourlyForecast(place)
  const { offsetMin } = usePlaceOffset(place)

  const points = (data?.data.properties?.periods ?? [])
    .filter((p) => p.startTime)
    .slice(0, 24)
    .map((p) => {
      const utc = Date.parse(p.startTime!)
      return {
        utc,
        t: toWall(utc, offsetMin),
        temp: p.temperature,
        pop: p.probabilityOfPrecipitation?.value ?? 0,
        wind: [p.windDirection, p.windSpeed].filter(Boolean).join(' '),
        summary: p.shortForecast ?? '',
      }
    })

  if (points.length === 0) {
    return (
      <WidgetFrame title="Next 24 hours" meta={data?.meta} isLoading={isLoading} error={error as Error | null}>
        <p className="text-slate-400">No hourly forecast for this location.</p>
      </WidgetFrame>
    )
  }

  const first = points[0]
  const last = points[points.length - 1]
  const high = points.reduce((a, b) => (b.temp > a.temp ? b : a))
  const low = points.reduce((a, b) => (b.temp < a.temp ? b : a))
  const tempTicks = niceTicks(low.temp - 2, high.temp)
  const nights = nightSpans(first.utc, last.utc, place.lat, place.lon).map((n) => ({
    from: toWall(n.from, offsetMin),
    to: toWall(n.to, offsetMin),
  }))
  // half an hour of padding keeps the first and last precipitation bars whole
  const domain = [first.t - HALF_HOUR, last.t + HALF_HOUR]
  const ticks = clockTicks(first.t, last.t, 6)
  const maxPop = Math.max(...points.map((p) => p.pop))

  // a strip of empty bars says nothing the sentence doesn't
  const showPrecip = maxPop >= 5

  const tooltip = (
    <Tooltip
      cursor={cursorProps}
      content={(props) => (
        <ChartTooltip<(typeof points)[number]>
          {...(props as object)}
          describe={(p) => ({
            title: wallDayTime(p.t),
            rows: [
              { label: 'temperature', value: `${p.temp}°F`, color: COLOR.temp },
              { label: 'chance of precip', value: `${p.pop}%`, color: COLOR.precip },
              ...(p.wind ? [{ label: 'wind', value: p.wind }] : []),
            ],
            note: p.summary,
          })}
        />
      )}
    />
  )

  return (
    <WidgetFrame
      title="Next 24 hours"
      subtitle="Temperature, °F"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      <div className="h-36">
        <ResponsiveContainer>
          <LineChart data={points} margin={MARGIN} syncId={`hourly-${place.lat},${place.lon}`}>
            {nights.map((n) => (
              <ReferenceArea key={n.from} x1={n.from} x2={n.to} fill={COLOR.night} fillOpacity={0.55} zIndex={BEHIND} />
            ))}
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="t" type="number" domain={domain} ticks={ticks} tickFormatter={showPrecip ? () => '' : hourOrDay} height={showPrecip ? 4 : 18} {...axisProps} />
            <YAxis width={32} domain={[tempTicks[0], tempTicks[tempTicks.length - 1]]} ticks={tempTicks} {...yAxisProps} />
            {tooltip}
            <Line type="monotone" dataKey="temp" stroke={COLOR.temp} strokeWidth={2} dot={false} activeDot={activeDot} isAnimationActive={false} />
            {high.temp !== low.temp &&
              [high, low].map((p) => (
                <ReferenceDot
                  key={p.t}
                  x={p.t}
                  y={p.temp}
                  {...activeDot}
                  fill={COLOR.temp}
                  label={{ value: `${p.temp}°`, position: p === high ? 'top' : 'bottom', ...directLabel }}
                />
              ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {showPrecip ? `Chance of precipitation, up to ${maxPop}%` : 'Chance of precipitation stays under 5%'}
      </p>
      {showPrecip && (
        <div className="h-16">
          <ResponsiveContainer>
            <BarChart data={points} margin={{ ...MARGIN, top: 6 }} syncId={`hourly-${place.lat},${place.lon}`}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="t" type="number" domain={domain} ticks={ticks} tickFormatter={hourOrDay} height={18} {...axisProps} />
              <YAxis width={32} domain={[0, 100]} ticks={[0, 50, 100]} {...yAxisProps} />
              <Tooltip cursor={cursorProps} content={() => null} />
              <Bar dataKey="pop" fill={COLOR.precip} barSize={6} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </WidgetFrame>
  )
}
