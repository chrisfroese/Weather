import { describe, expect, it } from 'vitest'
import {
  addWidget,
  defaultDashboard,
  loadDashboard,
  placeWidget,
  removeWidget,
  saveDashboard,
  togglePin,
  withColumns,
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

  it('gives layouts saved before columns existed a balanced column each', () => {
    const storage = memoryStorage()
    const legacy = defaultDashboard().map(({ column: _column, ...rest }) => rest)
    storage.setItem('weather.dashboard', JSON.stringify(legacy))
    const items = loadDashboard(storage)
    expect(items.map((i) => i.instanceId)).toEqual(legacy.map((i) => i.instanceId))
    expect(new Set(items.map((i) => i.column))).toEqual(new Set([0, 1]))
  })

  it('keeps remaining panels in their column when one is removed', () => {
    const items = defaultDashboard()
    const after = withColumns(removeWidget(items, items[0].instanceId))
    expect(after).toEqual(items.slice(1))
  })

  it('placeWidget drops beside a target, or last in an empty spot', () => {
    const items = defaultDashboard()
    const [a, b, c] = items.map((i) => i.instanceId)
    const ids = (list: typeof items) => list.map((i) => i.instanceId)
    const after = placeWidget(items, a, 1, c, 'after')
    expect(ids(after).slice(0, 3)).toEqual([b, c, a])
    expect(after[2].column).toBe(1)
    expect(ids(placeWidget(items, c, 0, a, 'before')).slice(0, 3)).toEqual([c, a, b])
    expect(ids(placeWidget(items, a, 0, null)).at(-1)).toBe(a)
    expect(placeWidget(items, a, 1, a)).toBe(items)
  })

  it('ignores corrupt storage', () => {
    const storage = memoryStorage()
    storage.setItem('weather.dashboard', '{oops')
    expect(loadDashboard(storage).length).toBeGreaterThan(0)
  })
})
