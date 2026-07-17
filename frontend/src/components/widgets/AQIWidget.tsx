/** Air quality widget: overall AQI + per-pollutant breakdown.
 * Data: EPA AirNow (station observations); Open-Meteo air quality
 * (CAMS-derived) when no AirNow key is configured. */

import { useQuery } from '@tanstack/react-query'
import { airCurrent } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import { aqiCategory } from '../../lib/aqi'
import WidgetFrame from './WidgetFrame'

export default function AQIWidget() {
  const { selected } = useLocationState()
  const { data, isLoading, error } = useQuery({
    queryKey: ['air-current', selected.lat, selected.lon],
    queryFn: () => airCurrent(selected.lat, selected.lon),
    refetchInterval: 5 * 60 * 1000,
  })

  let overall: number | null = null
  let rows: { name: string; value: string }[] = []

  if (data) {
    if (Array.isArray(data.data)) {
      const observations = data.data
      overall = observations.reduce<number | null>(
        (max, o) => (o.AQI != null && (max == null || o.AQI > max) ? o.AQI : max),
        null,
      )
      rows = observations.map((o) => ({
        name: o.ParameterName ?? '?',
        value: `AQI ${o.AQI ?? '—'} (${o.Category?.Name ?? '—'})`,
      }))
    } else {
      const current = data.data.current ?? {}
      overall = current.us_aqi != null ? Number(current.us_aqi) : null
      rows = [
        { name: 'PM2.5', value: `${current.pm2_5 ?? '—'} µg/m³` },
        { name: 'PM10', value: `${current.pm10 ?? '—'} µg/m³` },
        { name: 'Ozone', value: `${current.ozone ?? '—'} µg/m³` },
        { name: 'NO₂', value: `${current.nitrogen_dioxide ?? '—'} µg/m³` },
      ]
    }
  }
  const category = overall != null ? aqiCategory(overall) : null

  return (
    <WidgetFrame
      title="Air quality"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {overall != null && category ? (
        <div>
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-slate-900"
              style={{ backgroundColor: category.color }}
            >
              {Math.round(overall)}
            </span>
            <p className="font-medium">{category.label}</p>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {rows.map((row) => (
              <div key={row.name} className="contents">
                <dt className="text-slate-500">{row.name}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="text-slate-500">No air quality data for this location.</p>
      )}
    </WidgetFrame>
  )
}
