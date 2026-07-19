/** Fire summary widget: satellite hotspots nearby, current NIFC incidents,
 * and red-flag/fire-weather alerts.
 * Data: NASA FIRMS (key required), NIFC WFIGS, NWS alerts. */

import { useQuery } from '@tanstack/react-query'
import { fireAlerts, fireHotspots, fireIncidents } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import WidgetFrame from './WidgetFrame'

export default function FireWidget() {
  const { selected } = useLocationState()
  const bbox = [selected.lon - 1.5, selected.lat - 1.5, selected.lon + 1.5, selected.lat + 1.5] as const

  const hotspots = useQuery({
    queryKey: ['fire-hotspots', Math.round(selected.lat), Math.round(selected.lon)],
    queryFn: () => fireHotspots(...bbox),
    refetchInterval: 15 * 60 * 1000,
    retry: false,
  })
  const incidents = useQuery({
    queryKey: ['fire-incidents', Math.round(selected.lat), Math.round(selected.lon)],
    queryFn: () => fireIncidents(...bbox),
    staleTime: 30 * 60 * 1000,
    retry: false,
  })
  const alerts = useQuery({
    queryKey: ['fire-alerts', selected.lat, selected.lon],
    queryFn: () => fireAlerts(selected.lat, selected.lon),
    refetchInterval: 5 * 60 * 1000,
  })

  const firmsMissingKey = hotspots.error?.message.includes('FIRMS_MAP_KEY') ?? false
  const hotspotCount = hotspots.data?.data.length ?? null
  const incidentList = incidents.data?.data ?? []
  const fireWarnings = alerts.data?.data.features ?? []

  return (
    <WidgetFrame
      title="Fires"
      meta={hotspots.data?.meta ?? incidents.data?.meta}
      isLoading={hotspots.isLoading && incidents.isLoading}
      error={null}
    >
      <div className="space-y-2">
        {fireWarnings.length > 0 && (
          <div className="rounded border border-orange-700 bg-orange-950/40 p-2 text-xs">
            <p className="font-semibold text-orange-300">Fire weather</p>
            <ul className="mt-1 space-y-0.5 text-orange-200">
              {fireWarnings.map((f, i) => (
                <li key={f.id ?? i}>{f.properties.event}: {f.properties.headline}</li>
              ))}
            </ul>
          </div>
        )}
        <p>
          🛰{' '}
          {firmsMissingKey ? (
            <span className="text-slate-500">
              Hotspots need a free NASA FIRMS key — set FIRMS_MAP_KEY in .env.
            </span>
          ) : hotspotCount != null ? (
            `${hotspotCount} satellite hotspot${hotspotCount === 1 ? '' : 's'} detected nearby (past 24 h)`
          ) : hotspots.error ? (
            <span className="text-amber-400">Hotspot data unavailable.</span>
          ) : (
            '…'
          )}
        </p>
        {incidentList.length === 0 ? (
          <p className="text-slate-500">No active wildland fire incidents within ~150 km.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {incidentList.slice(0, 5).map((incident) => (
              <li key={`${incident.name}-${incident.lat}`} className="rounded border border-slate-700 p-2">
                <p className="font-medium text-slate-200">🔥 {incident.name}</p>
                <p className="text-slate-400">
                  {incident.acres != null ? `${incident.acres} acres` : 'size unknown'}
                  {incident.percent_contained != null
                    ? ` · ${incident.percent_contained}% contained`
                    : ''}
                  {incident.discovered
                    ? ` · discovered ${new Date(incident.discovered).toLocaleDateString()}`
                    : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </WidgetFrame>
  )
}
