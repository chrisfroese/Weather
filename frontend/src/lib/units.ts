/** Unit conversion + display helpers for NWS metric observation values. */

export function cToF(celsius: number): number {
  return (celsius * 9) / 5 + 32
}

/** "21.0°C" NWS obs → "70°F (21°C)"; null-safe. */
export function formatTemp(celsius: number | null | undefined): string {
  if (celsius == null) return '—'
  return `${Math.round(cToF(celsius))}°F (${Math.round(celsius)}°C)`
}

export function kmhToMph(kmh: number): number {
  return kmh * 0.621371
}

export function formatWind(
  speedKmh: number | null | undefined,
  directionDeg: number | null | undefined,
): string {
  if (speedKmh == null) return '—'
  const mph = Math.round(kmhToMph(speedKmh))
  return directionDeg == null ? `${mph} mph` : `${mph} mph ${compass(directionDeg)}`
}

export function compass(degrees: number): string {
  const points = [
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
  ]
  return points[Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16]
}

export function formatPercent(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value)}%`
}

export function formatTimestamp(iso: string | number | undefined): string {
  if (iso == null) return ''
  const date = typeof iso === 'number' ? new Date(iso * 1000) : new Date(iso)
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
