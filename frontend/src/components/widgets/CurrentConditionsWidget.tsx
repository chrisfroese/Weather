/** Current conditions widget. Data: NWS latest observation, Open-Meteo
 * fallback. NWS stations sometimes publish an observation with every reading
 * blank; then this hour's forecast is shown and labeled as a forecast. */

import { useQuery } from '@tanstack/react-query'
import { useHourlyForecast } from '../../hooks/useHourlyForecast'
import { weatherCurrent } from '../../lib/api'
import type { Place } from '../../lib/location'
import { cToF, formatPercent, formatTemp, formatWind } from '../../lib/units'
import WidgetFrame from './WidgetFrame'

const num = (v: number | string | null | undefined) => (v == null ? null : Number(v))

export default function CurrentConditionsWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-current', place.lat, place.lon],
    queryFn: () => weatherCurrent(place.lat, place.lon),
    refetchInterval: 5 * 60 * 1000,
  })
  const hourly = useHourlyForecast(place)

  const nws = data?.data.properties
  const om = data?.data.current
  const station = data?.meta.station

  const tempC = nws ? num(nws.temperature?.value) : num(om?.temperature_2m)
  const thisHour = hourly.data?.data.properties?.periods?.find(
    (p) => p.startTime && Date.parse(p.startTime) + 3_600_000 > Date.now(),
  )
  const useForecast = tempC == null && thisHour != null
  const tempF = tempC != null ? Math.round(cToF(tempC)) : (thisHour?.temperature ?? null)
  const sky = nws?.textDescription || (useForecast ? thisHour.shortForecast : '')

  const wind = nws
    ? formatWind(nws.windSpeed?.value, nws.windDirection?.value)
    : formatWind(num(om?.wind_speed_10m), num(om?.wind_direction_10m))
  const details = [
    ['Humidity', formatPercent(nws ? nws.relativeHumidity?.value : num(om?.relative_humidity_2m))],
    [
      'Wind',
      wind === '—' && useForecast
        ? [thisHour.windSpeed, thisHour.windDirection].filter(Boolean).join(' ') || '—'
        : wind,
    ],
    ['Dew point', formatTemp(nws?.dewpoint?.value)],
  ].filter(([, value]) => value !== '—')

  return (
    <WidgetFrame
      title="Current conditions"
      subtitle={!useForecast && station}
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {tempF == null ? (
        <p className="text-slate-400">
          {station ?? 'The nearest station'} hasn’t reported a temperature.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div>
            <p className="text-5xl font-semibold leading-none text-slate-50">{tempF}°F</p>
            <p className="mt-1.5 text-slate-300">
              {sky}
              {tempC != null && <span className="text-slate-400"> {Math.round(tempC)}°C</span>}
            </p>
          </div>
          {details.length > 0 && (
            <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
              {details.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-slate-400">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
      {useForecast && (
        <p className="mt-2 text-xs text-amber-300">
          Forecast for this hour. {station ?? 'The nearest station'} hasn’t reported a temperature.
        </p>
      )}
    </WidgetFrame>
  )
}
