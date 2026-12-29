/** Round axis ticks (steps of 1, 2 or 5 × 10ⁿ) that enclose the data. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return []
  const span = max - min || Math.abs(max) || 1
  const magnitude = 10 ** Math.floor(Math.log10(span / target))
  const ratio = span / target / magnitude
  const step = (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * magnitude
  const first = Math.floor(min / step)
  const last = Math.max(Math.ceil(max / step), first + 1)
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(6)))
}
