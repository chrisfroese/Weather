/** 7-day forecast: one row per day with the low-high range drawn on a scale
 * shared by the whole week. Data: NWS gridpoint forecast, Open-Meteo daily
 * fallback. */

import { useQuery } from '@tanstack/react-query'
import { weatherForecast } from '../../lib/api'
import { forecastDays, type ForecastDay } from '../../lib/forecast'
import type { Place } from '../../lib/location'
import { cToF } from '../../lib/units'
import RangeBar from '../charts/RangeBar'
import WidgetFrame from './WidgetFrame'

function fromOpenMeteo(daily: Record<string, (number | string)[]>): ForecastDay[] {
  const fahrenheit = (v: number | string | undefined) => (v == null ? null : Math.round(cToF(Number(v))))
  return (daily.time ?? []).map((day, i) => ({
    key: String(day),
    name: new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }),
    high: fahrenheit(daily.temperature_2m_max?.[i]),
    low: fahrenheit(daily.temperature_2m_min?.[i]),
    summary: '',
    precipChance: null,
    wetterAtNight: false,
  }))
}

const degrees = (v: number | null) => (v == null ? '–' : `${v}°`)

export default function ForecastWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-forecast', place.lat, place.lon],
    queryFn: () => weatherForecast(place.lat, place.lon),
    refetchInterval: 30 * 60 * 1000,
  })

  const periods = data?.data.properties?.periods ?? []
  const days = periods.length > 0 ? forecastDays(periods) : fromOpenMeteo(data?.data.daily ?? {})
  const temps = days.flatMap((d) => [d.low, d.high]).filter((t) => t != null)
  const min = Math.min(...temps)
  const max = Math.max(...temps)

  return (
    <WidgetFrame
      title="7-day forecast"
      subtitle="Low to high, °F, and chance of precipitation"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {days.length === 0 && <p className="text-slate-400">No forecast for this location.</p>}
      <ol>
        {days.map((d) => (
          <li
            key={d.key}
            className="flex items-center gap-2.5 border-t border-slate-800 py-1.5 first:border-t-0"
          >
            {d.icon && <img src={d.icon} alt="" width={32} height={32} className="rounded" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium text-slate-100">{d.name}</span>
                <span className="w-7 text-right tabular-nums text-slate-400">
                  <span className="sr-only">Low </span>
                  {degrees(d.low)}
                </span>
                <span className="w-[30%] shrink-0">
                  <RangeBar low={d.low} high={d.high} min={min} max={max} />
                </span>
                <span className="w-7 text-right font-semibold tabular-nums text-slate-50">
                  <span className="sr-only">High </span>
                  {degrees(d.high)}
                </span>
              </div>
              {(d.summary || (d.precipChance ?? 0) >= 5) && (
                <p className="flex justify-between gap-2 text-xs text-slate-400">
                  <span className="truncate" title={d.summary}>{d.summary}</span>
                  {(d.precipChance ?? 0) >= 5 && (
                    <span className="shrink-0 text-slate-300">
                      {d.precipChance}%{d.wetterAtNight ? ' overnight' : ''}
                    </span>
                  )}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </WidgetFrame>
  )
}
