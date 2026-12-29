/** Dashboard layout state: which widgets are shown, their order, and any
 * per-widget pinned location. Persisted per user in localStorage. */

import type { Place } from './location'

export type WidgetId =
  | 'current'
  | 'forecast'
  | 'hourly'
  | 'wind'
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
  wind: 'Wind & gusts',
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
  /** Which column the panel sits in when the dashboard is two columns wide.
   * Stored, not derived from rendered heights, so panels never jump sides
   * when data loads or an alert is expanded. */
  column: Column
}

export type Column = 0 | 1

/** Typical rendered heights (px), used only to balance panels that have no
 * column yet. */
const TYPICAL_HEIGHT: Record<WidgetId, number> = {
  current: 170,
  forecast: 430,
  hourly: 300,
  wind: 270,
  alerts: 120,
  aqi: 175,
  uv: 140,
  sunmoon: 245,
  tides: 380,
  streamflow: 320,
  fires: 120,
  lightning: 115,
  thisday: 260,
  sensors: 160,
}

type UnplacedItem = Omit<DashboardItem, 'column'> & { column?: unknown }

/** Give every item without a valid column the currently shorter one. */
export function withColumns(items: UnplacedItem[]): DashboardItem[] {
  const heights = [0, 0]
  const isPlaced = (i: UnplacedItem) => i.column === 0 || i.column === 1
  for (const item of items) {
    if (isPlaced(item)) heights[item.column as Column] += TYPICAL_HEIGHT[item.widgetId]
  }
  return items.map((item) => {
    if (isPlaced(item)) return item as DashboardItem
    const column: Column = heights[1] < heights[0] ? 1 : 0
    heights[column] += TYPICAL_HEIGHT[item.widgetId]
    return { ...item, column }
  })
}

const STORAGE_KEY = 'weather.dashboard'

const DEFAULT_ORDER: WidgetId[] = [
  'current',
  'alerts',
  'forecast',
  'hourly',
  'wind',
  'sunmoon',
  'uv',
  'aqi',
  'lightning',
  'streamflow',
  'tides',
  'thisday',
  'fires',
]

let counter = 0
export function newInstanceId(widgetId: string): string {
  counter += 1
  return `${widgetId}-${Date.now().toString(36)}-${counter}`
}

export function defaultDashboard(): DashboardItem[] {
  return withColumns(
    DEFAULT_ORDER.map((widgetId) => ({
      instanceId: newInstanceId(widgetId),
      widgetId,
      pinned: null,
    })),
  )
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
    return items.length > 0 ? withColumns(items) : defaultDashboard()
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
  return withColumns([...items, { instanceId: newInstanceId(widgetId), widgetId, pinned: null }])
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

/** Drop a panel into `column`, next to `overId` (or last when null). */
export function placeWidget(
  items: DashboardItem[],
  activeId: string,
  column: Column,
  overId: string | null,
  side: 'before' | 'after' = 'before',
): DashboardItem[] {
  const active = items.find((i) => i.instanceId === activeId)
  if (!active || activeId === overId) return items
  const next = items.filter((i) => i.instanceId !== activeId)
  const overIndex = next.findIndex((i) => i.instanceId === overId)
  const at = overIndex === -1 ? next.length : overIndex + (side === 'after' ? 1 : 0)
  next.splice(at, 0, { ...active, column })
  return next
}
