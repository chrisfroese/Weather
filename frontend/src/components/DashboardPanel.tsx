/** Widget dashboard panel. Placeholder grid until widgets land in Phase 4+. */

import { useLocationState } from '../context/LocationContext'
import { formatCoords } from '../lib/coords'

export default function DashboardPanel() {
  const { selected } = useLocationState()
  return (
    <div className="p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
        Dashboard — {selected.name} ({formatCoords(selected.lat, selected.lon, 2)})
      </h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {['Current conditions', '7-day forecast', 'Active alerts', 'Sun & moon'].map((title) => (
          <div
            key={title}
            className="rounded-lg border border-dashed border-slate-700 p-4 text-sm text-slate-500"
          >
            {title} widget — coming in a later phase
          </div>
        ))}
      </div>
    </div>
  )
}
