/** Color-blind-safe severity palette for NWS alerts (no red/green reliance).
 * Severity is always also shown as text, never color alone. */

export const SEVERITY_COLORS: Record<string, string> = {
  Extreme: '#a855f7', // purple
  Severe: '#f97316', // orange
  Moderate: '#eab308', // yellow
  Minor: '#38bdf8', // sky blue
  Unknown: '#94a3b8', // slate
}

/** Sort helper: most severe first. */
export function bySeverity(a: { severity?: string }, b: { severity?: string }): number {
  const order = Object.keys(SEVERITY_COLORS)
  const rank = (s = 'Unknown') => (order.includes(s) ? order.indexOf(s) : order.length)
  return rank(a.severity) - rank(b.severity)
}

export function severityColor(severity: string | undefined): string {
  return SEVERITY_COLORS[severity ?? 'Unknown'] ?? SEVERITY_COLORS.Unknown
}
