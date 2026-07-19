/** Hourly forecast chart: next 24 h temperature.
 * Data: NWS gridpoint hourly forecast (Open-Meteo hourly fallback shape not
 * charted; NWS covers all U.S. locations). */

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
import { weatherForecastHourly } from '../../lib/api'
import type { Place } from '../../lib/location'
import WidgetFrame from './WidgetFrame'

const LINE = '#f97316'

export default function HourlyForecastWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-hourly', place.lat, place.lon],
    queryFn: () => weatherForecastHourly(place.lat, place.lon),
    refetchInterval: 30 * 60 * 1000,
  })

  const points = (data?.data.properties?.periods ?? []).slice(0, 24).map((p) => ({
    t: p.startTime ? new Date(p.startTime).getTime() : 0,
    temp: p.temperature,
    pop: p.probabilityOfPrecipitation?.value ?? null,
    summary: p.shortForecast ?? '',
  }))

  return (
    <WidgetFrame
      title="Hourly forecast (24 h)"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {points.length > 0 && (
        <div className="h-36">
          <ResponsiveContainer>
            <LineChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v: number) =>
                  new Date(v).toLocaleTimeString(undefined, { hour: 'numeric' })
                }
                stroke="#475569"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickLine={false}
              />
              <YAxis width={30} stroke="#475569" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 6,
                  fontSize: 12,
                }}
                labelStyle={{ color: '#94a3b8' }}
                labelFormatter={(v) =>
                  new Date(Number(v)).toLocaleString(undefined, {
                    weekday: 'short',
                    hour: 'numeric',
                  })
                }
                formatter={(value, _name, item) => {
                  const pop = (item?.payload as { pop?: number | null })?.pop
                  const summary = (item?.payload as { summary?: string })?.summary
                  return [
                    `${value}°F${pop != null ? ` · ${pop}% precip` : ''} — ${summary}`,
                    'Temperature',
                  ]
                }}
              />
              <Line type="monotone" dataKey="temp" stroke={LINE} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </WidgetFrame>
  )
}
