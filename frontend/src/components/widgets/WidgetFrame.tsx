/** Shared widget chrome: title, data-source credit, loading/error states,
 * and the "cached from [timestamp]" badge when data is stale. */

import { useContext } from 'react'
import type { ReactNode } from 'react'
import type { Meta } from '../../lib/api'
import { formatTimestamp } from '../../lib/units'
import { PanelControlsContext } from './panelControls'

const SOURCE_LABELS: Record<string, string> = {
  nws: 'NOAA / National Weather Service',
  'open-meteo': 'Open-Meteo',
  usno: 'U.S. Naval Observatory',
  airnow: 'EPA AirNow',
  'epa-uv': 'EPA Envirofacts',
  coops: 'NOAA CO-OPS',
  'usgs-water': 'USGS Water Services',
  swpc: 'NOAA SWPC',
  firms: 'NASA FIRMS',
  nifc: 'NIFC',
  glm: 'NOAA GOES lightning mapper',
}

interface Props {
  title: string
  /** One line under the title: what is plotted, units, station. */
  subtitle?: ReactNode
  meta?: Meta
  isLoading?: boolean
  error?: Error | null
  children?: ReactNode
}

export default function WidgetFrame({ title, subtitle, meta, isLoading, error, children }: Props) {
  const controls = useContext(PanelControlsContext)
  return (
    <section
      aria-label={title}
      className="group/panel rounded-lg border border-slate-800 bg-slate-900 px-3 pb-2.5 pt-2"
    >
      <div className="flex items-start gap-1">
        {controls?.grip}
        <div className="min-w-0 flex-1 py-0.5">
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
          {controls?.pinnedTo && (
            <p className="text-xs text-sky-300">Pinned to {controls.pinnedTo}</p>
          )}
        </div>
        {controls?.actions}
      </div>
      <div className="mt-1.5 text-sm text-slate-200">
        {isLoading && <p className="animate-pulse text-slate-400">Loading…</p>}
        {error && !isLoading && (
          <p role="alert" className="text-amber-400">
            Unavailable: {error.message}
          </p>
        )}
        {!isLoading && !error && children}
      </div>
      {(meta?.source || meta?.stale) && (
        <p className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-[11px] text-slate-400">
          {meta.source && <span>{SOURCE_LABELS[meta.source] ?? meta.source}</span>}
          {meta.stale && (
            <span
              className="rounded bg-amber-900/60 px-1.5 font-medium text-amber-300"
              title="The data source is unreachable; showing the last cached data."
            >
              Cached {formatTimestamp(meta.cached_at)}
            </span>
          )}
        </p>
      )}
    </section>
  )
}
