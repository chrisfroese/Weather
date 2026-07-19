/** Widget dashboard panel. Add/remove/reorder arrives in the dashboard-UX
 * phase; for now renders the Phase 4 widgets in a responsive grid. */

import { useLocationState } from '../context/LocationContext'
import { formatCoords } from '../lib/coords'
import CurrentConditionsWidget from './widgets/CurrentConditionsWidget'
import ForecastWidget from './widgets/ForecastWidget'
import AlertsWidget from './widgets/AlertsWidget'
import SunMoonWidget from './widgets/SunMoonWidget'
import UVWidget from './widgets/UVWidget'
import AQIWidget from './widgets/AQIWidget'
import LightningWidget from './widgets/LightningWidget'
import StreamflowWidget from './widgets/StreamflowWidget'
import TideWidget from './widgets/TideWidget'
import FireWidget from './widgets/FireWidget'

export default function DashboardPanel() {
  const { selected } = useLocationState()
  return (
    <div className="p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
        {selected.name} · {formatCoords(selected.lat, selected.lon, 2)}
      </h2>
      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-2">
        <CurrentConditionsWidget />
        <AlertsWidget />
        <SunMoonWidget />
        <UVWidget />
        <AQIWidget />
        <LightningWidget />
        <StreamflowWidget />
        <TideWidget />
        <FireWidget />
        <div className="xl:col-span-2">
          <ForecastWidget />
        </div>
      </div>
    </div>
  )
}
