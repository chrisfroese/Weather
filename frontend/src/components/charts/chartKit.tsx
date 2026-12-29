/** Shared chart styling and tooltip, so every chart reads the same way.
 * Colors mean the same thing everywhere: orange is temperature (the high when
 * paired), blue is water level/flow (or the low when paired), aqua is
 * precipitation, violet is wind. Validated together for color-blind separation and contrast
 * on the panel surface (#0f172a). */

import type { ReactNode } from 'react'

export const COLOR = {
  temp: '#e76624',
  water: '#338ced',
  low: '#338ced',
  precip: '#00a888',
  wind: '#9085e9',
  surface: '#0f172a',
  grid: '#1e293b',
  axis: '#475569',
  ink: '#e2e8f0',
  muted: '#94a3b8',
  night: '#020617',
} as const

/** Recharts z-index that puts night shading under the grid and the data. */
export const BEHIND = -200

export const axisProps = {
  stroke: COLOR.axis,
  tick: { fill: COLOR.muted, fontSize: 11 },
  tickLine: false,
  interval: 'preserveStartEnd',
} as const

export const yAxisProps = { ...axisProps, axisLine: false, interval: 0 } as const

export const gridProps = { stroke: COLOR.grid, vertical: false } as const

export const cursorProps = { stroke: COLOR.muted, strokeWidth: 1 } as const

export const activeDot = { r: 4, stroke: COLOR.surface, strokeWidth: 2 } as const

export const directLabel = { fill: COLOR.ink, fontSize: 11, fontWeight: 600 } as const

export interface TooltipRow {
  label: string
  value: string
  color?: string
  dashed?: boolean
}

interface TooltipProps<T> {
  active?: boolean
  payload?: readonly { payload?: T }[]
  describe: (point: T) => { title: string; rows: TooltipRow[]; note?: ReactNode }
}

/** Use as `<Tooltip content={(p) => <ChartTooltip {...p} describe={…} />} />`. */
export function ChartTooltip<T>({ active, payload, describe }: TooltipProps<T>) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  const { title, rows, note } = describe(point)
  return (
    <div className="max-w-52 rounded-md border border-slate-600 bg-slate-950 px-2.5 py-1.5 text-xs shadow-lg">
      <p className="text-slate-400">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-1.5">
          {row.color && (
            <svg width="12" height="2" aria-hidden="true">
              <line x2="12" y1="1" y2="1" stroke={row.color} strokeWidth="2" strokeDasharray={row.dashed ? '4 2' : undefined} />
            </svg>
          )}
          <span className="font-semibold text-slate-50">{row.value}</span>
          <span className="text-slate-400">{row.label}</span>
        </p>
      ))}
      {note && <p className="text-slate-300">{note}</p>}
    </div>
  )
}
