/** Main view: map alongside the widget dashboard; stacks on narrow screens. */

import MapView from '../components/MapView'
import DashboardPanel from '../components/DashboardPanel'

export default function Home() {
  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[3fr_2fr]">
      <section aria-label="Interactive map" className="h-[50vh] lg:h-[calc(100vh-49px)]">
        <MapView />
      </section>
      <section
        aria-label="Dashboard widgets"
        className="overflow-y-auto border-t border-slate-800 lg:border-l lg:border-t-0 lg:h-[calc(100vh-49px)]"
      >
        <DashboardPanel />
      </section>
    </div>
  )
}
