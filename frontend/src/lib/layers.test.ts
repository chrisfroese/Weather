import { describe, expect, it } from 'vitest'
import { DEFAULT_LAYERS, loadLayers, saveLayers } from './layers'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

describe('layer persistence', () => {
  it('returns defaults when nothing stored', () => {
    expect(loadLayers(memoryStorage())).toEqual(DEFAULT_LAYERS)
  })

  it('roundtrips saved preferences', () => {
    const storage = memoryStorage()
    const layers = loadLayers(storage).map((l) =>
      l.id === 'alerts' ? { ...l, enabled: false, opacity: 0.8 } : l,
    )
    saveLayers(layers, storage)
    const reloaded = loadLayers(storage)
    expect(reloaded.find((l) => l.id === 'alerts')).toMatchObject({
      enabled: false,
      opacity: 0.8,
    })
  })

  it('keeps new registry layers when stored state predates them', () => {
    const storage = memoryStorage()
    storage.setItem('weather.layers', JSON.stringify([{ id: 'alerts', enabled: false }]))
    const layers = loadLayers(storage)
    expect(layers).toHaveLength(DEFAULT_LAYERS.length)
    expect(layers.find((l) => l.id === 'alerts')?.enabled).toBe(false)
  })

  it('ignores corrupt stored state', () => {
    const storage = memoryStorage()
    storage.setItem('weather.layers', 'not-json')
    expect(loadLayers(storage)).toEqual(DEFAULT_LAYERS)
  })
})
