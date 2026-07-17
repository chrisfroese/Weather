/** Location model + recent-locations persistence (localStorage, last 10). */

export interface Place {
  name: string
  lat: number
  lon: number
}

const RECENTS_KEY = 'weather.recentLocations'
const MAX_RECENTS = 10

export const DEFAULT_PLACE: Place = {
  name: 'College Park, MD',
  lat: 38.98,
  lon: -76.94,
}

export function loadRecents(storage: Pick<Storage, 'getItem'> = localStorage): Place[] {
  try {
    const raw = storage.getItem(RECENTS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (p): p is Place =>
        typeof p === 'object' &&
        p !== null &&
        typeof (p as Place).name === 'string' &&
        typeof (p as Place).lat === 'number' &&
        typeof (p as Place).lon === 'number',
    )
  } catch {
    return []
  }
}

export function pushRecent(
  place: Place,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Place[] {
  const existing = loadRecents(storage).filter(
    (p) => !(p.lat === place.lat && p.lon === place.lon),
  )
  const next = [place, ...existing].slice(0, MAX_RECENTS)
  try {
    storage.setItem(RECENTS_KEY, JSON.stringify(next))
  } catch {
    // storage full/blocked: recents just won't persist
  }
  return next
}
