import { describe, expect, it } from 'vitest'
import {
  addWidget,
  defaultDashboard,
  loadDashboard,
  moveWidget,
  removeWidget,
  saveDashboard,
  togglePin,
} from './dashboard'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

const place = { name: 'Denver', lat: 39.74, lon: -104.99 }

describe('dashboard state', () => {
  it('defaults to the full widget set', () => {
    const items = loadDashboard(memoryStorage())
    expect(items.length).toBeGreaterThanOrEqual(12)
    expect(items.every((i) => i.pinned === null)).toBe(true)
  })

  it('roundtrips through storage', () => {
    const storage = memoryStorage()
    let items = defaultDashboard()
    items = removeWidget(items, items[0].instanceId)
    items = togglePin(items, items[0].instanceId, place)
    saveDashboard(items, storage)
    const reloaded = loadDashboard(storage)
    expect(reloaded).toEqual(items)
  })

  it('add/remove manage instances independently (duplicates allowed)', () => {
    let items = defaultDashboard()
    const before = items.length
    items = addWidget(items, 'current')
    expect(items).toHaveLength(before + 1)
    const duplicates = items.filter((i) => i.widgetId === 'current')
    expect(duplicates).toHaveLength(2)
    items = removeWidget(items, duplicates[0].instanceId)
    expect(items.filter((i) => i.widgetId === 'current')).toHaveLength(1)
  })

  it('togglePin pins then unpins', () => {
    let items = defaultDashboard()
    const id = items[0].instanceId
    items = togglePin(items, id, place)
    expect(items[0].pinned).toEqual(place)
    items = togglePin(items, id, place)
    expect(items[0].pinned).toBeNull()
  })

  it('moveWidget reorders', () => {
    const items = defaultDashboard()
    const moved = moveWidget(items, 0, 2)
    expect(moved[2].instanceId).toBe(items[0].instanceId)
    expect(moved).toHaveLength(items.length)
  })

  it('ignores corrupt storage', () => {
    const storage = memoryStorage()
    storage.setItem('weather.dashboard', '{oops')
    expect(loadDashboard(storage).length).toBeGreaterThan(0)
  })
})
