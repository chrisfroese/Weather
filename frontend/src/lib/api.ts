/** Typed fetch helpers for the backend proxy (/api in dev and prod). */

export interface Meta {
  cached_at: number
  stale: boolean
  from_cache: boolean
}

export interface Envelope<T> {
  data: T
  meta: Meta
}

export interface GeocodeResult {
  display_name: string
  lat: string
  lon: string
}

export async function apiGet<T>(path: string, params?: Record<string, string>): Promise<T> {
  const query = params ? `?${new URLSearchParams(params)}` : ''
  const response = await fetch(`/api${path}${query}`)
  if (!response.ok) {
    let detail = `${response.status}`
    try {
      const body: unknown = await response.json()
      if (body && typeof body === 'object' && 'error' in body) {
        detail = String((body as { error: unknown }).error)
      }
    } catch {
      // non-JSON error body; status alone is fine
    }
    throw new Error(detail)
  }
  return (await response.json()) as T
}

export function geocodeSearch(q: string): Promise<Envelope<GeocodeResult[]>> {
  return apiGet('/geocode/search', { q })
}

export function geocodeReverse(lat: number, lon: number): Promise<Envelope<GeocodeResult>> {
  return apiGet('/geocode/reverse', { lat: String(lat), lon: String(lon) })
}
