/** Lightning widget: GLM flash count near the selected location (past 60
 * min, 100 km radius). Data: NOAA GOES GLM L2 via the backend ingest worker. */

import { useQuery } from '@tanstack/react-query'
import { lightningSummary } from '../../lib/api'
import type { Place } from '../../lib/location'
import WidgetFrame from './WidgetFrame'

export default function LightningWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['lightning-summary', place.lat, place.lon],
    queryFn: () => lightningSummary(place.lat, place.lon),
    refetchInterval: 60 * 1000,
    retry: 1,
  })

  const summary = data?.data

  return (
    <WidgetFrame
      title="Lightning"
      subtitle={`Past 60 minutes, within ${summary?.radius_km ?? 100} km`}
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {summary && (
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="font-medium">
            <span className="text-2xl font-semibold leading-none text-slate-50">
              {summary.count.toLocaleString()}
            </span>{' '}
            flash{summary.count === 1 ? '' : 'es'}
          </p>
          <p className="text-xs text-slate-400">
            {summary.nearest_km != null
              ? `Nearest ${Math.round(summary.nearest_km)} km away`
              : 'None detected anywhere in the satellite view'}
          </p>
        </div>
      )}
    </WidgetFrame>
  )
}
