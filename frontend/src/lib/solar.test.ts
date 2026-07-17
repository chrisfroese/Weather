import { describe, expect, it } from 'vitest'
import { nightPolygon, subsolarPoint, sunPosition, sunTimes } from './solar'

describe('sunPosition', () => {
  it('declination near +23.4° at June solstice', () => {
    const { declinationDeg } = sunPosition(new Date(Date.UTC(2026, 5, 21, 12)))
    expect(declinationDeg).toBeGreaterThan(23)
    expect(declinationDeg).toBeLessThan(23.7)
  })

  it('declination near 0° at March equinox', () => {
    const { declinationDeg } = sunPosition(new Date(Date.UTC(2026, 2, 20, 12)))
    expect(Math.abs(declinationDeg)).toBeLessThan(1)
  })
})

describe('subsolarPoint', () => {
  it('is near lon 0 at solar noon UTC (equation of time small in mid-July)', () => {
    const { lon } = subsolarPoint(new Date(Date.UTC(2026, 6, 17, 12)))
    expect(Math.abs(lon)).toBeLessThan(3)
  })

  it('is near the antimeridian at midnight UTC', () => {
    const { lon } = subsolarPoint(new Date(Date.UTC(2026, 6, 17, 0)))
    expect(Math.abs(lon)).toBeGreaterThan(177)
  })
})

describe('nightPolygon', () => {
  it('closes over the winter pole (south in July)', () => {
    const feature = nightPolygon(new Date(Date.UTC(2026, 6, 17, 6)))
    const ring = feature.geometry.coordinates[0]
    expect(ring.some(([, lat]) => lat === -90)).toBe(true)
    expect(ring.length).toBeGreaterThan(180)
  })
})

describe('sunTimes', () => {
  const lat = 38.98
  const lon = -76.94

  it('orders sunrise < solar noon < sunset', () => {
    const t = sunTimes(new Date(Date.UTC(2026, 6, 17)), lat, lon)
    expect(t.sunriseUtc!.getTime()).toBeLessThan(t.solarNoonUtc.getTime())
    expect(t.solarNoonUtc.getTime()).toBeLessThan(t.sunsetUtc!.getTime())
  })

  it('gives ~14.5h day at 39°N in mid-July', () => {
    const t = sunTimes(new Date(Date.UTC(2026, 6, 17)), lat, lon)
    const hours = (t.sunsetUtc!.getTime() - t.sunriseUtc!.getTime()) / 3_600_000
    expect(hours).toBeGreaterThan(14)
    expect(hours).toBeLessThan(15)
  })

  it('gives ~12h day at the equinox', () => {
    const t = sunTimes(new Date(Date.UTC(2026, 2, 20)), lat, lon)
    const hours = (t.sunsetUtc!.getTime() - t.sunriseUtc!.getTime()) / 3_600_000
    expect(Math.abs(hours - 12)).toBeLessThan(0.3)
  })

  it('reports polar day/night inside the arctic circle', () => {
    expect(sunTimes(new Date(Date.UTC(2026, 6, 17)), 80, 0).polar).toBe('day')
    expect(sunTimes(new Date(Date.UTC(2026, 11, 21)), 80, 0).polar).toBe('night')
  })
})
