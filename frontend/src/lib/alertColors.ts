/** Color-blind-safe severity palette for NWS alerts (no red/green reliance).
 * Severity is always also shown as text, never color alone. */

export const SEVERITY_COLORS: Record<string, string> = {
  Extreme: '#a855f7', // purple
  Severe: '#f97316', // orange
  Moderate: '#eab308', // yellow
  Minor: '#38bdf8', // sky blue
  Unknown: '#94a3b8', // slate
}

export function severityColor(severity: string | undefined): string {
  return SEVERITY_COLORS[severity ?? 'Unknown'] ?? SEVERITY_COLORS.Unknown
}
