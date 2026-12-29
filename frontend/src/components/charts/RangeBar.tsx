/** Low-to-high bar on a scale shared by sibling rows. Decorative: callers
 * print both values beside it. */

import { COLOR } from './chartKit'

interface Props {
  low: number | null
  high: number | null
  /** Shared scale for all rows. */
  min: number
  max: number
  muted?: boolean
}

export default function RangeBar({ low, high, min, max, muted }: Props) {
  const span = max - min || 1
  const from = low ?? high
  const to = high ?? low
  return (
    <span aria-hidden="true" className="relative block h-1.5 rounded-full bg-slate-800">
      {from != null && to != null && (
        <span
          className="absolute inset-y-0 min-w-1.5 rounded-full"
          style={{
            left: `min(${((from - min) / span) * 100}%, 100% - 6px)`,
            width: `${((to - from) / span) * 100}%`,
            backgroundColor: muted ? '#64748b' : COLOR.temp,
          }}
        />
      )}
    </span>
  )
}
