/** "This day in prior years": today's date across the past 5 years, drawn on
 * one temperature scale with today's forecast for comparison.
 * Data: Open-Meteo ERA5 archive via backend (cached 24 h per year). */

import { useQuery } from '@tanstack/react-query'
import { historyThisDay, weatherForecast } from '../../lib/api'
import { forecastDays } from '../../lib/forecast'
import type { Place } from '../../lib/location'
import { cToF } from '../../lib/units'
import RangeBar from '../charts/RangeBar'
import WidgetFrame from './WidgetFrame'

const toF = (c: number | null) => (c == null ? null : Math.round(cToF(c)))
const degrees = (v: number | null) => (v == null ? '–' : `${v}°`)

export default function ThisDayWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['history-this-day', place.lat, place.lon],
    queryFn: () => historyThisDay(place.lat, place.lon),
    staleTime: 24 * 60 * 60 * 1000,
  })
  const forecast = useQuery({
    queryKey: ['weather-forecast', place.lat, place.lon],
    queryFn: () => weatherForecast(place.lat, place.lon),
    refetchInterval: 30 * 60 * 1000,
  })

  const years = (data?.data ?? []).map((row) => ({
    label: row.date.slice(0, 4),
    low: toF(row.tmin_c),
    high: toF(row.tmax_c),
    precip: row.precip_mm != null ? `${row.precip_mm.toFixed(1)} mm` : '–',
    isForecast: false,
  }))
  const today = forecastDays(forecast.data?.data.properties?.periods ?? [])[0]
  // after dark the first period is tonight, which has no high to compare
  const rows =
    today?.high != null && today.low != null
      ? [{ label: 'Forecast', low: today.low, high: today.high, precip: '', isForecast: true }, ...years]
      : years
  const temps = rows.flatMap((r) => [r.low, r.high]).filter((t) => t != null)
  const min = Math.min(...temps)
  const max = Math.max(...temps)

  return (
    <WidgetFrame
      title="This day in prior years"
      subtitle="Low to high, °F, and precipitation"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {years.length > 0 ? (
        <table className="w-full tabular-nums">
          <caption className="sr-only">
            Low and high temperature and precipitation on this date in prior years
          </caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Low</th>
              <th scope="col">Range</th>
              <th scope="col">High</th>
              <th scope="col">Precipitation</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className="py-1 pr-2 text-left font-normal text-slate-300">
                  {row.label}
                </th>
                <td className="w-8 text-right text-slate-400">{degrees(row.low)}</td>
                <td className="w-2/5 px-2">
                  <RangeBar low={row.low} high={row.high} min={min} max={max} muted={!row.isForecast} />
                </td>
                <td className="w-8 font-semibold text-slate-50">{degrees(row.high)}</td>
                <td className="whitespace-nowrap pl-3 text-right text-xs text-slate-400">{row.precip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-slate-400">No archive data for this date.</p>
      )}
    </WidgetFrame>
  )
}
