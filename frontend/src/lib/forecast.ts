/** Fold NWS 12-hour periods into one row per day: a daytime high plus the
 * following night's low. */

import type { NWSForecastPeriod } from './api'
import { stampWeekday } from './placeTime'

export interface ForecastDay {
  key: string
  name: string
  high: number | null
  low: number | null
  icon?: string
  summary: string
  /** Highest chance of precipitation across the day and night, percent. */
  precipChance: number | null
  /** The night is wetter than the day, so the summary won't mention it. */
  wetterAtNight: boolean
}

export function forecastDays(periods: NWSForecastPeriod[]): ForecastDay[] {
  const days: ForecastDay[] = []
  for (const p of periods) {
    const chance = p.probabilityOfPrecipitation?.value ?? null
    const last = days.at(-1)
    if (!p.isDaytime && last && last.low === null) {
      last.low = p.temperature
      if (chance != null && chance > (last.precipChance ?? 0)) {
        last.precipChance = chance
        last.wetterAtNight = true
      }
      continue
    }
    days.push({
      key: String(p.number),
      // "Today"/"Tonight", then short weekdays that fit a narrow panel
      name: (days.length > 0 && stampWeekday(p.startTime)) || p.name,
      high: p.isDaytime ? p.temperature : null,
      low: p.isDaytime ? null : p.temperature,
      icon: p.icon,
      summary: p.shortForecast ?? '',
      precipChance: chance,
      wetterAtNight: false,
    })
  }
  return days
}
