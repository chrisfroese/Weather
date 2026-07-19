/** Normalizers for the historical comparison view: shape NCEI GHCND rows,
 * Open-Meteo ERA5 arrays, NCEI normals, and NWS forecast periods into one
 * daily series (temperatures in °F, precipitation in mm). */

import { cToF } from './units'
import type { NWSForecastPeriod } from './api'

export interface DailyRow {
  date: string // YYYY-MM-DD
  tmaxF?: number
  tminF?: number
  precipMm?: number
  normalTmaxF?: number
  normalTminF?: number
  forecastTmaxF?: number
  forecastTminF?: number
}

interface NCEIRow {
  datatype?: string
  date?: string
  value?: number
}

/** NCEI GHCND daily summaries (metric units: °C, mm). */
export function fromNCEI(results: NCEIRow[]): DailyRow[] {
  const byDate = new Map<string, DailyRow>()
  for (const row of results) {
    if (!row.date || row.value == null) continue
    const date = row.date.slice(0, 10)
    const entry = byDate.get(date) ?? { date }
    if (row.datatype === 'TMAX') entry.tmaxF = cToF(row.value)
    if (row.datatype === 'TMIN') entry.tminF = cToF(row.value)
    if (row.datatype === 'PRCP') entry.precipMm = row.value
    byDate.set(date, entry)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

interface ArchiveDaily {
  time?: string[]
  temperature_2m_max?: (number | null)[]
  temperature_2m_min?: (number | null)[]
  precipitation_sum?: (number | null)[]
}

/** Open-Meteo archive daily arrays (°C, mm). */
export function fromArchive(daily: ArchiveDaily): DailyRow[] {
  return (daily.time ?? []).map((date, i) => ({
    date,
    tmaxF: daily.temperature_2m_max?.[i] != null ? cToF(daily.temperature_2m_max[i]!) : undefined,
    tminF: daily.temperature_2m_min?.[i] != null ? cToF(daily.temperature_2m_min[i]!) : undefined,
    precipMm: daily.precipitation_sum?.[i] ?? undefined,
  }))
}

/** Merge NCEI NORMAL_DLY rows (tenths of °F per CDO convention for normals
 * with standard units; metric requests return °C) into existing rows. */
export function mergeNormals(rows: DailyRow[], normals: NCEIRow[], metric = true): DailyRow[] {
  const byMonthDay = new Map<string, { tmax?: number; tmin?: number }>()
  for (const row of normals) {
    if (!row.date || row.value == null) continue
    const monthDay = row.date.slice(5, 10)
    const entry = byMonthDay.get(monthDay) ?? {}
    const valueF = metric ? cToF(row.value) : row.value
    if (row.datatype === 'DLY-TMAX-NORMAL') entry.tmax = valueF
    if (row.datatype === 'DLY-TMIN-NORMAL') entry.tmin = valueF
    byMonthDay.set(monthDay, entry)
  }
  return rows.map((row) => {
    const normal = byMonthDay.get(row.date.slice(5, 10))
    return normal ? { ...row, normalTmaxF: normal.tmax, normalTminF: normal.tmin } : row
  })
}

/** Fold NWS 12-hour forecast periods into daily forecast highs/lows and
 * append/merge them onto the rows (temperatures already °F). */
export function mergeForecast(rows: DailyRow[], periods: NWSForecastPeriod[]): DailyRow[] {
  const byDate = new Map(rows.map((r) => [r.date, { ...r }]))
  for (const period of periods) {
    const start = (period as NWSForecastPeriod & { startTime?: string }).startTime
    if (!start) continue
    const date = start.slice(0, 10)
    const entry = byDate.get(date) ?? { date }
    if (period.isDaytime) entry.forecastTmaxF = period.temperature
    else entry.forecastTminF = period.temperature
    byDate.set(date, entry)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}
