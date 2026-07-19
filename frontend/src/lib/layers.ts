/** Map layer registry + per-user persistence of toggle/opacity state. */

export interface LayerConfig {
  id: string
  label: string
  enabled: boolean
  opacity: number
}

/** Registry grows as data layers land in later phases. */
export const DEFAULT_LAYERS: LayerConfig[] = [
  { id: 'alerts', label: 'NWS alerts', enabled: true, opacity: 0.35 },
  { id: 'aqi', label: 'Air quality (AQI)', enabled: false, opacity: 0.85 },
  { id: 'lightning', label: 'Lightning (GLM, 60 min)', enabled: false, opacity: 0.9 },
  { id: 'streamflow', label: 'Streamflow gages', enabled: false, opacity: 0.9 },
  { id: 'tides', label: 'Tide stations', enabled: false, opacity: 0.9 },
  { id: 'fires', label: 'Fire hotspots & incidents', enabled: false, opacity: 0.9 },
  { id: 'sensors', label: 'Local sensors', enabled: false, opacity: 0.9 },
  { id: 'terminator', label: 'Day/night terminator', enabled: false, opacity: 0.3 },
]

const LAYERS_KEY = 'weather.layers'

export function loadLayers(storage: Pick<Storage, 'getItem'> = localStorage): LayerConfig[] {
  let stored: Partial<LayerConfig>[] = []
  try {
    const raw = storage.getItem(LAYERS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) stored = parsed as Partial<LayerConfig>[]
  } catch {
    // corrupt state: fall back to defaults
  }
  // merge: stored prefs win per layer, but new registry layers still appear
  return DEFAULT_LAYERS.map((layer) => {
    const saved = stored.find((s) => s.id === layer.id)
    return {
      ...layer,
      enabled: typeof saved?.enabled === 'boolean' ? saved.enabled : layer.enabled,
      opacity: typeof saved?.opacity === 'number' ? saved.opacity : layer.opacity,
    }
  })
}

export function saveLayers(
  layers: LayerConfig[],
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  try {
    storage.setItem(LAYERS_KEY, JSON.stringify(layers))
  } catch {
    // persistence is best-effort
  }
}
