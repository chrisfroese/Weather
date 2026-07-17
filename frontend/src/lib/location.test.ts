import { describe, expect, it } from 'vitest'
import { loadRecents, pushRecent, type Place } from './location'

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

const place = (n: number): Place => ({ name: `Place ${n}`, lat: n, lon: -n })

describe('recent locations', () => {
  it('returns empty list when nothing stored', () => {
    expect(loadRecents(memoryStorage())).toEqual([])
  })

  it('pushes to the front and deduplicates by coordinates', () => {
    const storage = memoryStorage()
    pushRecent(place(1), storage)
    pushRecent(place(2), storage)
    pushRecent(place(1), storage)
    const recents = loadRecents(storage)
    expect(recents.map((p) => p.name)).toEqual(['Place 1', 'Place 2'])
  })

  it('caps the list at 10', () => {
    const storage = memoryStorage()
    for (let i = 0; i < 15; i++) pushRecent(place(i), storage)
    expect(loadRecents(storage)).toHaveLength(10)
    expect(loadRecents(storage)[0].name).toBe('Place 14')
  })

  it('ignores corrupt stored data', () => {
    const storage = memoryStorage()
    storage.data.set('weather.recentLocations', '{broken')
    expect(loadRecents(storage)).toEqual([])
  })
})
