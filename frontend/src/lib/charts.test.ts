import { describe, expect, it } from 'vitest'
import { forecastDays } from './forecast'
import { clockTicks, nightSpans, offsetMinutes, parseWall, stampDayTime, toWall } from './placeTime'
import { niceTicks } from './ticks'

describe('place time', () => {
  it('reads UTC offsets', () => {
    expect(offsetMinutes('2026-12-26T10:00:00-05:00')).toBe(-300)
    expect(offsetMinutes('2026-12-26T10:00:00+05:30')).toBe(330)
    expect(offsetMinutes('2026-12-26T10:00:00Z')).toBe(0)
    expect(offsetMinutes('2026-12-26')).toBeNull()
  })

  it('puts an instant and a station-local stamp on the same axis', () => {
    expect(toWall(Date.parse('2026-12-26T14:29:00Z'), -300)).toBe(parseWall('2026-12-26 09:29'))
  })

  it('formats a stamp on its own clock', () => {
    expect(stampDayTime('2026-12-28T19:00:00-05:00')).toMatch(/^Mon,? 7:00\sPM$/)
    expect(stampDayTime(undefined)).toBe('further notice')
  })

  it('ticks on clock hours', () => {
    const ticks = clockTicks(parseWall('2026-12-26 10:00'), parseWall('2026-12-27 09:00'), 6)
    expect(ticks.map((t) => new Date(t).getUTCHours())).toEqual([12, 18, 0, 6])
  })

  it('finds one night in a midday-to-midday window', () => {
    const start = Date.parse('2026-12-26T17:00:00Z')
    const spans = nightSpans(start, start + 86_400_000, 38.98, -76.94)
    expect(spans).toHaveLength(1)
    // USNO for this date: sunset 21:52Z, sunrise 12:25Z
    expect(Math.abs(spans[0].from - Date.parse('2026-12-26T21:52:00Z'))).toBeLessThan(180_000)
    expect(Math.abs(spans[0].to - Date.parse('2026-12-27T12:25:00Z'))).toBeLessThan(180_000)
  })

  it('handles polar day and polar night', () => {
    const june = Date.parse('2026-06-21T00:00:00Z')
    const december = Date.parse('2026-12-21T00:00:00Z')
    expect(nightSpans(june, june + 86_400_000, 78, 15)).toEqual([])
    expect(nightSpans(december, december + 86_400_000, 78, 15)).toEqual([
      { from: december, to: december + 86_400_000 },
    ])
  })
})

describe('niceTicks', () => {
  it('encloses the data with round steps', () => {
    expect(niceTicks(30, 47)).toEqual([30, 35, 40, 45, 50])
    expect(niceTicks(-0.446, 2.657)).toEqual([-1, 0, 1, 2, 3])
    expect(niceTicks(0, 727)).toEqual([0, 200, 400, 600, 800])
  })
  it('survives flat and empty data', () => {
    expect(niceTicks(5, 5).length).toBeGreaterThan(1)
    expect(niceTicks(0, 0).length).toBeGreaterThan(1)
    expect(niceTicks(Infinity, -Infinity)).toEqual([])
  })
})

describe('forecastDays', () => {
  const period = (number: number, isDaytime: boolean, temperature: number, chance: number) => ({
    number,
    name: `P${number}`,
    isDaytime,
    temperature,
    temperatureUnit: 'F',
    probabilityOfPrecipitation: { value: chance },
  })

  it('pairs each day with its night', () => {
    const days = forecastDays([period(1, true, 47, 0), period(2, false, 29, 40)])
    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({ name: 'P1', high: 47, low: 29, precipChance: 40, wetterAtNight: true })
  })

  it('keeps a leading night on its own row', () => {
    const days = forecastDays([period(1, false, 29, 0), period(2, true, 49, 0), period(3, false, 35, 0)])
    expect(days.map((d) => [d.high, d.low])).toEqual([
      [null, 29],
      [49, 35],
    ])
  })
})
