/** Shared widget chrome: title, data-source credit, loading/error states,
 * and the "cached from [timestamp]" badge when data is stale. */

import type { ReactNode } from 'react'
import type { Meta } from '../../lib/api'
import { formatTimestamp } from '../../lib/units'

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
}

interface Props {
  title: string
  meta?: Meta
  isLoading?: boolean
  error?: Error | null
  children?: ReactNode
}

export default function WidgetFrame({ title, meta, isLoading, error, children }: Props) {
  return (
    <section
      aria-label={title}
      className="flex flex-col rounded-lg border border-slate-700 bg-slate-900 p-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        {meta?.stale && (
          <span
            className="rounded bg-amber-900/60 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
            title="The data source is unreachable; showing the last cached data."
          >
            cached from {formatTimestamp(meta.cached_at)}
          </span>
        )}
      </div>
      <div className="mt-2 flex-1 text-sm text-slate-300">
        {isLoading && <p className="animate-pulse text-slate-500">Loading…</p>}
        {error && !isLoading && (
          <p role="alert" className="text-amber-400">
            Unavailable: {error.message}
          </p>
        )}
        {!isLoading && !error && children}
      </div>
      {meta?.source && (
        <p className="mt-2 text-[10px] text-slate-500">
          Source: {SOURCE_LABELS[meta.source] ?? meta.source}
        </p>
      )}
    </section>
  )
}
