/** Lightning widget: GLM flash count near the selected location (past 60
 * min, 100 km radius). Data: NOAA GOES GLM L2 via the backend ingest worker. */

import { useQuery } from '@tanstack/react-query'
import { lightningSummary } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import WidgetFrame from './WidgetFrame'

export default function LightningWidget() {
  const { selected } = useLocationState()
  const { data, isLoading, error } = useQuery({
    queryKey: ['lightning-summary', selected.lat, selected.lon],
    queryFn: () => lightningSummary(selected.lat, selected.lon),
    refetchInterval: 60 * 1000,
    retry: 1,
  })

  const summary = data?.data

  return (
    <WidgetFrame
      title="Lightning (GLM, past 60 min)"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {summary && (
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="text-3xl">
            {summary.count > 0 ? '⛈' : '🌤'}
          </span>
          <div>
            <p className="font-medium">
              {summary.count} flash{summary.count === 1 ? '' : 'es'} within {summary.radius_km} km
            </p>
            <p className="text-xs text-slate-400">
              {summary.nearest_km != null
                ? `Nearest detected flash: ${summary.nearest_km} km`
                : 'No flashes detected in range of this satellite view.'}
            </p>
          </div>
        </div>
      )}
    </WidgetFrame>
  )
}
