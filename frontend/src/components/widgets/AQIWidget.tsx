/** Air quality widget: overall AQI + per-pollutant breakdown.
 * Data: EPA AirNow (station observations); Open-Meteo air quality
 * (CAMS-derived) when no AirNow key is configured. */

import { useQuery } from '@tanstack/react-query'
import { airCurrent } from '../../lib/api'
import type { Place } from '../../lib/location'
import { aqiCategory } from '../../lib/aqi'
import ScaleBar from '../charts/ScaleBar'
import WidgetFrame from './WidgetFrame'

const AQI_BANDS = [50, 100, 150, 200, 300, 500].map((upTo) => ({
  upTo,
  color: aqiCategory(upTo).color,
}))

export default function AQIWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['air-current', place.lat, place.lon],
    queryFn: () => airCurrent(place.lat, place.lon),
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
        name: o.ParameterName === 'OZONE' ? 'Ozone' : (o.ParameterName ?? 'Unknown'),
        value: `${o.AQI ?? '–'} ${o.Category?.Name ?? ''}`,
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
      subtitle="U.S. air quality index"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {overall != null && category ? (
        <div>
          <p className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold leading-none text-slate-50">
              {Math.round(overall)}
            </span>
            <span className="font-medium">{category.label}</span>
          </p>
          <ScaleBar value={overall} bands={AQI_BANDS} />
          <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-xs">
            {rows.map((row) => (
              <div key={row.name} className="contents">
                <dt className="text-slate-400">{row.name}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="text-slate-400">No air quality data for this location.</p>
      )}
    </WidgetFrame>
  )
}
