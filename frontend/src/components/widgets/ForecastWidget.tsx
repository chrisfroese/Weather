/** 7-day forecast widget. Data: NWS gridpoint forecast, Open-Meteo daily fallback. */

import { useQuery } from '@tanstack/react-query'
import { weatherForecast } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import WidgetFrame from './WidgetFrame'

export default function ForecastWidget() {
  const { selected } = useLocationState()
  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-forecast', selected.lat, selected.lon],
    queryFn: () => weatherForecast(selected.lat, selected.lon),
    refetchInterval: 30 * 60 * 1000,
  })

  const periods = data?.data.properties?.periods ?? []
  const daily = data?.data.daily

  return (
    <WidgetFrame
      title="7-day forecast"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {periods.length > 0 && (
        <ol className="divide-y divide-slate-800">
          {periods.slice(0, 14).map((p) => (
            <li key={p.number} className="flex items-center gap-2 py-1.5">
              {p.icon && (
                <img src={p.icon} alt="" width={28} height={28} className="rounded" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-slate-200">
                  <span className="font-medium">{p.name}</span>{' '}
                  <span className="text-slate-400">{p.shortForecast}</span>
                </p>
              </div>
              <span className={p.isDaytime ? 'font-semibold' : 'text-slate-400'}>
                {p.temperature}°{p.temperatureUnit}
              </span>
            </li>
          ))}
        </ol>
      )}
      {periods.length === 0 && daily && (
        <ol className="divide-y divide-slate-800">
          {(daily.time as string[] | undefined)?.map((day, i) => (
            <li key={day} className="flex justify-between py-1.5">
              <span>{new Date(day).toLocaleDateString(undefined, { weekday: 'long' })}</span>
              <span>
                {Math.round(Number((daily.temperature_2m_min as number[])[i]))}° /{' '}
                <span className="font-semibold">
                  {Math.round(Number((daily.temperature_2m_max as number[])[i]))}°C
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </WidgetFrame>
  )
}
