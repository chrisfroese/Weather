/** Widget dashboard: add/remove widgets, drag (or keyboard) reorder via
 * dnd-kit, per-widget location pinning, all persisted in localStorage. */

import { Suspense, lazy, useState } from 'react'
import type { ComponentType } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useLocationState } from '../context/LocationContext'
import { formatCoords } from '../lib/coords'
import type { Place } from '../lib/location'
import {
  WIDGET_LABELS,
  addWidget,
  loadDashboard,
  moveWidget,
  removeWidget,
  saveDashboard,
  togglePin,
  type DashboardItem,
  type WidgetId,
} from '../lib/dashboard'
import CurrentConditionsWidget from './widgets/CurrentConditionsWidget'
import ForecastWidget from './widgets/ForecastWidget'
import AlertsWidget from './widgets/AlertsWidget'
import SunMoonWidget from './widgets/SunMoonWidget'
import UVWidget from './widgets/UVWidget'
import AQIWidget from './widgets/AQIWidget'
import LightningWidget from './widgets/LightningWidget'
import FireWidget from './widgets/FireWidget'
import ThisDayWidget from './widgets/ThisDayWidget'
import SensorsWidget from './widgets/SensorsWidget'

// chart widgets pull in Recharts; lazy-load so it stays out of the main bundle
const HourlyForecastWidget = lazy(() => import('./widgets/HourlyForecastWidget'))
const StreamflowWidget = lazy(() => import('./widgets/StreamflowWidget'))
const TideWidget = lazy(() => import('./widgets/TideWidget'))

const WIDGET_COMPONENTS: Record<WidgetId, ComponentType<{ place: Place }>> = {
  current: CurrentConditionsWidget,
  forecast: ForecastWidget,
  hourly: HourlyForecastWidget,
  alerts: AlertsWidget,
  aqi: AQIWidget,
  uv: UVWidget,
  sunmoon: SunMoonWidget,
  tides: TideWidget,
  streamflow: StreamflowWidget,
  fires: FireWidget,
  lightning: LightningWidget,
  thisday: ThisDayWidget,
  sensors: SensorsWidget,
}

function SortableWidget({
  item,
  selected,
  onRemove,
  onTogglePin,
}: {
  item: DashboardItem
  selected: Place
  onRemove: () => void
  onTogglePin: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.instanceId,
  })
  const place = item.pinned ?? selected
  const Widget = WIDGET_COMPONENTS[item.widgetId]
  const label = WIDGET_LABELS[item.widgetId]

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'z-10 opacity-80' : ''}
    >
      <div className="flex items-center justify-between rounded-t-lg border border-b-0 border-slate-700 bg-slate-800/60 px-2 py-0.5 text-xs text-slate-400">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${label} widget`}
          title="Drag to reorder (or focus and use arrow keys)"
          className="cursor-grab rounded px-1 hover:text-slate-200 focus:outline focus:outline-1 focus:outline-sky-500"
        >
          ⠿
        </button>
        <span className="truncate px-1">
          {item.pinned ? `📍 ${item.pinned.name}` : 'follows map'}
        </span>
        <span className="flex gap-1">
          <button
            type="button"
            onClick={onTogglePin}
            aria-pressed={item.pinned != null}
            aria-label={
              item.pinned
                ? `Unpin ${label} widget (follow map location)`
                : `Pin ${label} widget to ${selected.name}`
            }
            title={item.pinned ? 'Unpin (follow map)' : `Pin to ${selected.name}`}
            className="rounded px-1 hover:text-slate-200"
          >
            📌
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${label} widget`}
            title="Remove widget"
            className="rounded px-1 hover:text-rose-300"
          >
            ✕
          </button>
        </span>
      </div>
      <div className="[&>section]:rounded-t-none">
        <Suspense
          fallback={
            <section className="rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-500">
              Loading {label}…
            </section>
          }
        >
          <Widget place={place} />
        </Suspense>
      </div>
    </div>
  )
}

export default function DashboardPanel() {
  const { selected } = useLocationState()
  const [items, setItems] = useState<DashboardItem[]>(() => loadDashboard())
  const [adding, setAdding] = useState<WidgetId | ''>('')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function update(next: DashboardItem[]) {
    setItems(next)
    saveDashboard(next)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = items.findIndex((i) => i.instanceId === active.id)
    const to = items.findIndex((i) => i.instanceId === over.id)
    if (from !== -1 && to !== -1) update(moveWidget(items, from, to))
  }

  return (
    <div className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {selected.name} · {formatCoords(selected.lat, selected.lon, 2)}
        </h2>
        <form
          className="flex items-center gap-1 text-xs"
          onSubmit={(e) => {
            e.preventDefault()
            if (adding) {
              update(addWidget(items, adding))
              setAdding('')
            }
          }}
        >
          <label htmlFor="add-widget" className="text-slate-400">
            Add widget
          </label>
          <select
            id="add-widget"
            value={adding}
            onChange={(e) => setAdding(e.target.value as WidgetId | '')}
            className="rounded border border-slate-600 bg-slate-800 px-1.5 py-1 text-slate-100"
          >
            <option value="">Choose…</option>
            {Object.entries(WIDGET_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!adding}
            className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-slate-100 disabled:opacity-40"
          >
            Add
          </button>
        </form>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={items.map((i) => i.instanceId)} strategy={rectSortingStrategy}>
          <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-2">
            {items.map((item) => (
              <SortableWidget
                key={item.instanceId}
                item={item}
                selected={selected}
                onRemove={() => update(removeWidget(items, item.instanceId))}
                onTogglePin={() => update(togglePin(items, item.instanceId, selected))}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {items.length === 0 && (
        <p className="mt-6 text-sm text-slate-500">
          Dashboard is empty — add widgets with the control above.
        </p>
      )}
    </div>
  )
}
