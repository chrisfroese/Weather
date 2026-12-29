/** Widget dashboard: add/remove widgets, drag (or keyboard) reorder via
 * dnd-kit, per-widget location pinning, all persisted in localStorage. */

import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { SortableContext, useSortable } from '@dnd-kit/sortable'
import { useLocationState } from '../context/LocationContext'
import { formatCoords } from '../lib/coords'
import { CloseIcon, GripIcon, PinIcon } from './icons'
import WidgetFrame from './widgets/WidgetFrame'
import { PanelControlsContext } from './widgets/panelControls'
import type { Place } from '../lib/location'
import {
  WIDGET_LABELS,
  addWidget,
  loadDashboard,
  placeWidget,
  removeWidget,
  saveDashboard,
  togglePin,
  type Column,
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
const WindWidget = lazy(() => import('./widgets/WindWidget'))
const StreamflowWidget = lazy(() => import('./widgets/StreamflowWidget'))
const TideWidget = lazy(() => import('./widgets/TideWidget'))

const WIDGET_COMPONENTS: Record<WidgetId, ComponentType<{ place: Place }>> = {
  current: CurrentConditionsWidget,
  forecast: ForecastWidget,
  hourly: HourlyForecastWidget,
  wind: WindWidget,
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

/** Below this panel width a second column would squeeze the charts. */
const TWO_COLUMN_MIN_WIDTH = 600

const columnId = (column: Column) => `column-${column}`

interface DropTarget {
  column: Column
  overId: string | null
  side: 'before' | 'after'
}

/** Prefer the panel under the pointer, then the column's empty space. The
 * keyboard sensor has no pointer; it parks the dragged chip just inside its
 * target panel (see keyboardCoordinates), so test the chip's corner. */
const collisionDetection: CollisionDetection = (args) => {
  const { left, top } = args.collisionRect
  const hits = pointerWithin({
    ...args,
    pointerCoordinates: args.pointerCoordinates ?? { x: left, y: top },
  })
  const panels = hits.filter((h) => !String(h.id).startsWith('column-'))
  return panels.length > 0 ? panels : hits
}

const controlClass =
  'rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-500'

function DashboardWidget({
  item,
  selected,
  dropSide,
  onRemove,
  onTogglePin,
}: {
  item: DashboardItem
  selected: Place
  dropSide: 'before' | 'after' | null
  onRemove: () => void
  onTogglePin: () => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useSortable({
    id: item.instanceId,
  })
  const place = item.pinned ?? selected
  const Widget = WIDGET_COMPONENTS[item.widgetId]
  const label = WIDGET_LABELS[item.widgetId]

  const controls = {
    pinnedTo: item.pinned?.name ?? null,
    grip: (
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Move ${label} panel`}
        title="Drag to move (or press space, then arrow keys)"
        className={`-ml-1.5 cursor-grab touch-none ${controlClass}`}
      >
        <GripIcon />
      </button>
    ),
    actions: (
      <span className="-mr-1.5 flex">
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={item.pinned != null}
          aria-label={
            item.pinned
              ? `Unpin ${label} panel (follow map location)`
              : `Pin ${label} panel to ${selected.name}`
          }
          title={item.pinned ? 'Unpin (follow map)' : `Pin to ${selected.name}`}
          className={`${controlClass} ${item.pinned ? 'text-sky-300' : ''}`}
        >
          <PinIcon filled={item.pinned != null} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label} panel`}
          title="Remove panel"
          className={controlClass}
        >
          <CloseIcon />
        </button>
      </span>
    ),
  }

  return (
    <div ref={setNodeRef} className={`relative ${isDragging ? 'opacity-40' : ''}`}>
      {dropSide && (
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 h-1 rounded-full bg-sky-400 ${dropSide === 'before' ? '-top-2' : '-bottom-2'}`}
        />
      )}
      <PanelControlsContext.Provider value={controls}>
        <Suspense fallback={<WidgetFrame title={label} isLoading />}>
          <Widget place={place} />
        </Suspense>
      </PanelControlsContext.Provider>
    </div>
  )
}

function DashboardColumn({ column, children }: { column: Column; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: columnId(column) })
  return (
    <div ref={setNodeRef} className="flex min-w-0 flex-1 flex-col gap-3">
      {children}
    </div>
  )
}

/** True once the element is wide enough for two columns. */
function useTwoColumns(ref: React.RefObject<HTMLElement | null>): boolean {
  const [two, setTwo] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) =>
      setTwo(entry.contentRect.width >= TWO_COLUMN_MIN_WIDTH - 32),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return two
}

export default function DashboardPanel() {
  const { selected } = useLocationState()
  const [items, setItems] = useState<DashboardItem[]>(() => loadDashboard())
  const [adding, setAdding] = useState<WidgetId | ''>('')

  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [drop, setDrop] = useState<DropTarget | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const twoColumns = useTwoColumns(rootRef)

  const columns = useMemo<DashboardItem[][]>(
    () => (twoColumns ? [0, 1].map((c) => items.filter((i) => i.column === c)) : [items]),
    [items, twoColumns],
  )

  /** Up/down step through a column; left/right jump to the panel level with
   * the current one in the other column. */
  const keyboardCoordinates: KeyboardCoordinateGetter = (event, { active, context }) => {
    const rects = context.droppableRects
    const currentId = String(context.over?.id ?? active)
    const c = columns.findIndex((list) => list.some((i) => i.instanceId === currentId))
    if (c === -1) return undefined
    const index = columns[c].findIndex((i) => i.instanceId === currentId)
    const currentTop = rects.get(currentId)?.top ?? 0
    const distance = (i: DashboardItem) =>
      Math.abs((rects.get(i.instanceId)?.top ?? Infinity) - currentTop)

    let target: DashboardItem | undefined
    if (event.code === 'ArrowDown') target = columns[c][index + 1]
    else if (event.code === 'ArrowUp') target = columns[c][index - 1]
    else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      const other = columns[event.code === 'ArrowLeft' ? c - 1 : c + 1] ?? []
      target = [...other].sort((a, b) => distance(a) - distance(b))[0]
    } else return undefined

    event.preventDefault()
    const rect = target && rects.get(target.instanceId)
    return rect ? { x: rect.left + 4, y: rect.top + 4 } : undefined
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  )

  function update(next: DashboardItem[]) {
    setItems(next)
    saveDashboard(next)
  }

  function dropTarget(event: DragOverEvent | DragEndEvent): DropTarget | null {
    const { active, over } = event
    if (!over || active.id === over.id) return null
    if (over.id === columnId(0) || over.id === columnId(1)) {
      return { column: over.id === columnId(1) ? 1 : 0, overId: null, side: 'after' }
    }
    const from = items.findIndex((i) => i.instanceId === active.id)
    const to = items.findIndex((i) => i.instanceId === over.id)
    if (from === -1 || to === -1) return null
    const target = items[to]
    const sameList = !twoColumns || target.column === items[from].column
    const rect = active.rect.current.translated
    const below = rect != null && rect.top > over.rect.top + over.rect.height / 2
    return {
      // reordering the single-column view keeps the two-column arrangement
      column: twoColumns ? target.column : items[from].column,
      overId: target.instanceId,
      side: (sameList ? from < to : below) ? 'after' : 'before',
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const target = dropTarget(event)
    endDrag()
    if (target) {
      update(placeWidget(items, String(event.active.id), target.column, target.overId, target.side))
    }
  }

  function endDrag() {
    setDraggingId(null)
    setDrop(null)
  }

  const dragging = items.find((i) => i.instanceId === draggingId)
  return (
    <div ref={rootRef} className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight text-slate-50">{selected.name}</h2>
          <p className="text-xs text-slate-400">{formatCoords(selected.lat, selected.lon, 2)}</p>
        </div>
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
            Add panel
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

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={({ active }) => setDraggingId(String(active.id))}
        onDragOver={(event) => setDrop(dropTarget(event))}
        onDragMove={(event) => setDrop(dropTarget(event))}
        onDragEnd={handleDragEnd}
        onDragCancel={endDrag}
      >
        <SortableContext items={items.map((i) => i.instanceId)} strategy={() => null}>
          <div className="mt-3 flex gap-3">
            {columns.map((columnItems, c) => (
              <DashboardColumn key={c} column={c as Column}>
                {columnItems.map((item) => (
                  <DashboardWidget
                    key={item.instanceId}
                    item={item}
                    selected={selected}
                    dropSide={drop?.overId === item.instanceId ? drop.side : null}
                    onRemove={() => update(removeWidget(items, item.instanceId))}
                    onTogglePin={() => update(togglePin(items, item.instanceId, selected))}
                  />
                ))}
                {drop && drop.overId === null && drop.column === c && (
                  <div aria-hidden="true" className="h-1 rounded-full bg-sky-400" />
                )}
              </DashboardColumn>
            ))}
          </div>
        </SortableContext>
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div className="flex w-fit items-center gap-1 rounded-lg border border-sky-500 bg-slate-900 px-2 py-1.5 text-sm font-semibold shadow-xl">
              <GripIcon />
              {WIDGET_LABELS[dragging.widgetId]}
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {items.length === 0 && (
        <p className="mt-6 text-sm text-slate-400">
          No panels yet. Choose one from “Add panel” above.
        </p>
      )}
    </div>
  )
}
