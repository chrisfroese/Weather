/** Floating panel of map-layer toggles with per-layer opacity sliders. */

import { useState } from 'react'
import type { LayerConfig } from '../lib/layers'

interface Props {
  layers: LayerConfig[]
  onChange: (layers: LayerConfig[]) => void
}

export default function LayerPanel({ layers, onChange }: Props) {
  const [collapsed, setCollapsed] = useState(
    // on phones the open panel would cover most of the map
    () => window.matchMedia('(max-width: 640px)').matches,
  )

  function update(id: string, patch: Partial<LayerConfig>) {
    onChange(layers.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  return (
    <div className="absolute left-2 top-2 z-10 w-56 rounded-lg border border-slate-700 bg-slate-900/90 text-sm shadow-lg backdrop-blur">
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        aria-expanded={!collapsed}
        className="flex w-full items-center justify-between px-3 py-2 font-semibold text-slate-200"
      >
        Layers
        <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
      </button>
      {!collapsed && (
        <ul className="space-y-2 px-3 pb-3">
          {layers.map((layer) => (
            <li key={layer.id}>
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={layer.enabled}
                  onChange={(e) => update(layer.id, { enabled: e.target.checked })}
                  className="accent-sky-500"
                />
                {layer.label}
              </label>
              {layer.enabled && (
                <label className="mt-1 flex items-center gap-2 pl-6 text-xs text-slate-400">
                  Opacity
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={layer.opacity}
                    onChange={(e) => update(layer.id, { opacity: Number(e.target.value) })}
                    aria-label={`${layer.label} opacity`}
                    className="flex-1 accent-sky-500"
                  />
                </label>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
