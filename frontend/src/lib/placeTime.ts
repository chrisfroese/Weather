/** Clock helpers for showing times where the place is, not where the browser
 * is. "Wall" milliseconds are the place's local clock reading encoded as if it
 * were UTC, so charts can use one numeric axis and format with timeZone UTC. */

import { sunTimes } from './solar'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** "2026-12-26T10:00:00-05:00" → -300; null when there is no offset. */
export function offsetMinutes(iso: string | undefined): number | null {
  if (!iso) return null
  if (iso.endsWith('Z')) return 0
  const m = /([+-])(\d{2}):?(\d{2})$/.exec(iso.slice(10))
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null
}

export const toWall = (ms: number, offsetMin: number) => ms + offsetMin * 60_000

/** Offset-less station-local stamp ("2026-12-26 09:29") → wall ms. */
export const parseWall = (stamp: string) => Date.parse(`${stamp.replace(' ', 'T')}Z`)

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' })
  return (wall: number) => f.format(wall)
}
export const wallHour = format({ hour: 'numeric' })
export const wallTime = format({ hour: 'numeric', minute: '2-digit' })
export const wallWeekday = format({ weekday: 'short' })
export const wallDayTime = format({ weekday: 'short', hour: 'numeric', minute: '2-digit' })

/** "Mon 7:00 PM" on the clock the stamp was written in (its own offset). */
export function stampDayTime(iso: string | undefined): string {
  const offset = offsetMinutes(iso)
  return iso && offset != null ? wallDayTime(toWall(Date.parse(iso), offset)) : 'further notice'
}

/** "Mon", on the stamp's own clock; null without an offset. */
export function stampWeekday(iso: string | undefined): string | null {
  const offset = offsetMinutes(iso)
  return iso && offset != null ? wallWeekday(toWall(Date.parse(iso), offset)) : null
}

/** Wall-clock ticks at multiples of `stepHours` past midnight. */
export function clockTicks(start: number, end: number, stepHours: number): number[] {
  const step = stepHours * HOUR
  const ticks: number[] = []
  for (let t = Math.ceil(start / step) * step; t <= end; t += step) ticks.push(t)
  return ticks
}

/** Weekday at midnight, hour otherwise. */
export const hourOrDay = (wall: number) => (wall % DAY === 0 ? wallWeekday(wall) : wallHour(wall))

/** Spans of darkness (sunset to sunrise) within a real-time window. */
export function nightSpans(
  start: number,
  end: number,
  lat: number,
  lon: number,
): { from: number; to: number }[] {
  const spans: { from: number; to: number }[] = []
  let cursor = start
  for (let day = start - DAY; day <= end + DAY; day += DAY) {
    const sun = sunTimes(new Date(day), lat, lon)
    if (sun.polar === 'night') continue
    const noon = sun.solarNoonUtc.getTime()
    const rise = sun.sunriseUtc?.getTime() ?? noon - DAY / 2
    const set = sun.sunsetUtc?.getTime() ?? noon + DAY / 2
    if (set <= cursor) continue
    if (rise >= end) break
    // sub-minute slivers are rounding between consecutive polar days
    if (rise - cursor > 60_000) spans.push({ from: cursor, to: rise })
    cursor = Math.max(cursor, set)
  }
  if (cursor < end) spans.push({ from: cursor, to: end })
  return spans
}
