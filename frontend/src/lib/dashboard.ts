/** Dashboard layout state: which widgets are shown, their order, and any
 * per-widget pinned location. Persisted per user in localStorage. */

import type { Place } from './location'

export type WidgetId =
  | 'current'
  | 'forecast'
  | 'hourly'
  | 'alerts'
  | 'aqi'
  | 'uv'
  | 'sunmoon'
  | 'tides'
  | 'streamflow'
  | 'fires'
  | 'lightning'
  | 'thisday'
  | 'sensors'

export const WIDGET_LABELS: Record<WidgetId, string> = {
  current: 'Current conditions',
  forecast: '7-day forecast',
  hourly: 'Hourly forecast chart',
  alerts: 'Active alerts',
  aqi: 'Air quality',
  uv: 'UV index',
  sunmoon: 'Sun & moon',
  tides: 'Tides',
  streamflow: 'Streamflow',
  fires: 'Fires',
  lightning: 'Lightning',
  thisday: 'This day in prior years',
  sensors: 'Local sensors',
}

export interface DashboardItem {
  instanceId: string
  widgetId: WidgetId
  /** null = follow the map's selected location. */
  pinned: Place | null
}

const STORAGE_KEY = 'weather.dashboard'

const DEFAULT_ORDER: WidgetId[] = [
  'current',
  'alerts',
  'forecast',
  'hourly',
  'sunmoon',
  'uv',
  'aqi',
  'lightning',
  'streamflow',
  'tides',
  'fires',
  'thisday',
]

let counter = 0
export function newInstanceId(widgetId: string): string {
  counter += 1
  return `${widgetId}-${Date.now().toString(36)}-${counter}`
}

export function defaultDashboard(): DashboardItem[] {
  return DEFAULT_ORDER.map((widgetId) => ({
    instanceId: newInstanceId(widgetId),
    widgetId,
    pinned: null,
  }))
}

export function loadDashboard(
  storage: Pick<Storage, 'getItem'> = localStorage,
): DashboardItem[] {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return defaultDashboard()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return defaultDashboard()
    const items = parsed.filter(
      (item): item is DashboardItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as DashboardItem).instanceId === 'string' &&
        (item as DashboardItem).widgetId in WIDGET_LABELS,
    )
    return items.length > 0 ? items : defaultDashboard()
  } catch {
    return defaultDashboard()
  }
}

export function saveDashboard(
  items: DashboardItem[],
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // persistence is best-effort
  }
}

export function addWidget(items: DashboardItem[], widgetId: WidgetId): DashboardItem[] {
  return [...items, { instanceId: newInstanceId(widgetId), widgetId, pinned: null }]
}

export function removeWidget(items: DashboardItem[], instanceId: string): DashboardItem[] {
  return items.filter((item) => item.instanceId !== instanceId)
}

export function togglePin(
  items: DashboardItem[],
  instanceId: string,
  place: Place,
): DashboardItem[] {
  return items.map((item) =>
    item.instanceId === instanceId
      ? { ...item, pinned: item.pinned == null ? place : null }
      : item,
  )
}

export function moveWidget(
  items: DashboardItem[],
  fromIndex: number,
  toIndex: number,
): DashboardItem[] {
  const next = [...items]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}
