/** Current conditions widget. Data: NWS latest observation, Open-Meteo fallback. */

import { useQuery } from '@tanstack/react-query'
import { weatherCurrent } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import { formatPercent, formatTemp, formatWind } from '../../lib/units'
import WidgetFrame from './WidgetFrame'

export default function CurrentConditionsWidget() {
  const { selected } = useLocationState()
  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-current', selected.lat, selected.lon],
    queryFn: () => weatherCurrent(selected.lat, selected.lon),
    refetchInterval: 5 * 60 * 1000,
  })

  const nws = data?.data.properties
  const om = data?.data.current

  return (
    <WidgetFrame
      title="Current conditions"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {nws && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
          <dt className="text-slate-500">Conditions</dt>
          <dd>{nws.textDescription || '—'}</dd>
          <dt className="text-slate-500">Temperature</dt>
          <dd className="font-medium">{formatTemp(nws.temperature?.value)}</dd>
          <dt className="text-slate-500">Humidity</dt>
          <dd>{formatPercent(nws.relativeHumidity?.value)}</dd>
          <dt className="text-slate-500">Wind</dt>
          <dd>{formatWind(nws.windSpeed?.value, nws.windDirection?.value)}</dd>
          <dt className="text-slate-500">Dew point</dt>
          <dd>{formatTemp(nws.dewpoint?.value)}</dd>
          {data?.meta.station && (
            <>
              <dt className="text-slate-500">Station</dt>
              <dd>{data.meta.station}</dd>
            </>
          )}
        </dl>
      )}
      {!nws && om && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
          <dt className="text-slate-500">Temperature</dt>
          <dd className="font-medium">{formatTemp(Number(om.temperature_2m))}</dd>
          <dt className="text-slate-500">Humidity</dt>
          <dd>{formatPercent(Number(om.relative_humidity_2m))}</dd>
          <dt className="text-slate-500">Wind</dt>
          <dd>{formatWind(Number(om.wind_speed_10m), Number(om.wind_direction_10m))}</dd>
        </dl>
      )}
    </WidgetFrame>
  )
}
