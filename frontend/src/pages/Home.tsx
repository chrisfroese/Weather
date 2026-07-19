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
    <div className="grid h-full grid-cols-1 lg:grid-cols-[3fr_2fr]">
      <section aria-label="Interactive map" className="relative h-[50vh] lg:h-[calc(100vh-49px)]">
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
        className="overflow-y-auto border-t border-slate-800 lg:h-[calc(100vh-49px)] lg:border-l lg:border-t-0"
      >
        <DashboardPanel />
      </section>
    </div>
  )
}
