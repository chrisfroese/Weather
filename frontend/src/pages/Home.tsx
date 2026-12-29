/** Main view: map + layer panel alongside the widget dashboard; stacks on
 * narrow screens. Owns the persisted map-layer state. */

import { Suspense, lazy, useState } from 'react'
import LayerPanel from '../components/LayerPanel'
import DashboardPanel from '../components/DashboardPanel'
import { loadLayers, saveLayers, type LayerConfig } from '../lib/layers'

// MapLibre is the largest dependency; split it out of the main bundle
const MapView = lazy(() => import('../components/MapView'))

export default function Home() {
  const [layers, setLayers] = useState<LayerConfig[]>(() => loadLayers())

  function handleLayersChange(next: LayerConfig[]) {
    setLayers(next)
    saveLayers(next)
  }

  return (
    <div className="grid grid-cols-1 lg:h-full lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
      <section aria-label="Interactive map" className="relative isolate h-[45vh] lg:h-full">
        <LayerPanel layers={layers} onChange={handleLayersChange} />
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Loading map…
            </div>
          }
        >
          <MapView layers={layers} />
        </Suspense>
      </section>
      <section
        aria-label="Dashboard widgets"
        className="border-t border-slate-800 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0"
      >
        <DashboardPanel />
      </section>
    </div>
  )
}
