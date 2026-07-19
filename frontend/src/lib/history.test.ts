import { describe, expect, it } from 'vitest'
import { fromArchive, fromNCEI, mergeForecast, mergeNormals } from './history'

describe('fromNCEI', () => {
  it('groups datatypes by date and converts C to F', () => {
    const rows = fromNCEI([
      { datatype: 'TMAX', date: '2026-06-02T00:00:00', value: 30 },
      { datatype: 'TMIN', date: '2026-06-02T00:00:00', value: 20 },
      { datatype: 'PRCP', date: '2026-06-02T00:00:00', value: 5.2 },
      { datatype: 'TMAX', date: '2026-06-01T00:00:00', value: 25 },
    ])
    expect(rows.map((r) => r.date)).toEqual(['2026-06-01', '2026-06-02'])
    expect(rows[1].tmaxF).toBe(86)
    expect(rows[1].tminF).toBe(68)
    expect(rows[1].precipMm).toBe(5.2)
  })
})

describe('fromArchive', () => {
  it('zips parallel arrays and skips nulls', () => {
    const rows = fromArchive({
      time: ['2026-06-01', '2026-06-02'],
      temperature_2m_max: [25, null],
      temperature_2m_min: [15, 16],
      precipitation_sum: [0, 2.5],
    })
    expect(rows[0].tmaxF).toBe(77)
    expect(rows[1].tmaxF).toBeUndefined()
    expect(rows[1].precipMm).toBe(2.5)
  })
})

describe('mergeNormals', () => {
  it('matches normals by month-day across years', () => {
    const rows = fromArchive({ time: ['2026-06-01'], temperature_2m_max: [25] })
    const merged = mergeNormals(rows, [
      { datatype: 'DLY-TMAX-NORMAL', date: '2010-06-01T00:00:00', value: 28 },
      { datatype: 'DLY-TMIN-NORMAL', date: '2010-06-01T00:00:00', value: 17 },
    ])
    expect(merged[0].normalTmaxF).toBeCloseTo(82.4)
    expect(merged[0].normalTminF).toBeCloseTo(62.6)
  })
})

describe('mergeForecast', () => {
  it('folds day/night periods into daily forecast high/low', () => {
    const merged = mergeForecast(
      [{ date: '2026-07-19', tmaxF: 90 }],
      [
        { number: 1, name: 'Today', temperature: 95, temperatureUnit: 'F', isDaytime: true, startTime: '2026-07-19T06:00:00-04:00' },
        { number: 2, name: 'Tonight', temperature: 72, temperatureUnit: 'F', isDaytime: false, startTime: '2026-07-19T18:00:00-04:00' },
        { number: 3, name: 'Sunday', temperature: 97, temperatureUnit: 'F', isDaytime: true, startTime: '2026-07-20T06:00:00-04:00' },
      ] as never,
    )
    expect(merged[0].forecastTmaxF).toBe(95)
    expect(merged[0].forecastTminF).toBe(72)
    expect(merged[1]).toMatchObject({ date: '2026-07-20', forecastTmaxF: 97 })
  })
})
