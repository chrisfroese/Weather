/** API client for sensor endpoints: public data + Basic-Auth admin CRUD.
 * Admin credentials live in sessionStorage only (never localStorage). */

/** Sensor as served without auth; the endpoint URL may embed credentials. */
export interface PublicSensor {
  id: number
  name: string
  sensor_type: string
  lat: number
  lon: number
  protocol: string
  poll_interval_seconds: number
  has_auth: boolean
  field_mapping: Record<string, string>
  active: boolean
  last_reading: Record<string, unknown> | null
  last_polled_at: number | null
  last_error: string | null
}

export interface Sensor extends PublicSensor {
  endpoint_url: string
}

export interface SensorInput {
  name: string
  sensor_type: string
  lat: number
  lon: number
  endpoint_url: string
  protocol: string
  poll_interval_seconds: number
  auth_config?: Record<string, unknown> | null
  field_mapping: Record<string, string>
  active: boolean
}

const CREDS_KEY = 'weather.adminAuth'

export function saveAdminCreds(username: string, password: string): void {
  sessionStorage.setItem(CREDS_KEY, btoa(`${username}:${password}`))
}

export function clearAdminCreds(): void {
  sessionStorage.removeItem(CREDS_KEY)
}

export function hasAdminCreds(): boolean {
  return sessionStorage.getItem(CREDS_KEY) != null
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const creds = sessionStorage.getItem(CREDS_KEY)
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      ...(creds ? { Authorization: `Basic ${creds}` } : {}),
      'Content-Type': 'application/json',
    },
  })
  if (response.status === 401) {
    clearAdminCreds()
    throw new Error('unauthorized')
  }
  if (!response.ok) {
    let detail = String(response.status)
    try {
      const body = (await response.json()) as { detail?: string; error?: string }
      detail = body.detail ?? body.error ?? detail
    } catch {
      // keep status text
    }
    throw new Error(detail)
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
}

export const sensorsPublic = async (): Promise<PublicSensor[]> => {
  const response = await fetch('/api/sensors')
  if (!response.ok) throw new Error(String(response.status))
  return (await response.json()) as PublicSensor[]
}

export const adminListSensors = () => adminFetch<Sensor[]>('/admin/sensors')
export const adminCreateSensor = (input: SensorInput) =>
  adminFetch<Sensor>('/admin/sensors', { method: 'POST', body: JSON.stringify(input) })
export const adminUpdateSensor = (id: number, input: SensorInput) =>
  adminFetch<Sensor>(`/admin/sensors/${id}`, { method: 'PUT', body: JSON.stringify(input) })
export const adminDeleteSensor = (id: number) =>
  adminFetch<void>(`/admin/sensors/${id}`, { method: 'DELETE' })
