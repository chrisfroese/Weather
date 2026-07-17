import { describe, expect, it } from 'vitest'
import { formatCoords, wrapLongitude } from './coords'

describe('formatCoords', () => {
  it('formats northern/western coordinates', () => {
    expect(formatCoords(38.98, -76.94, 2)).toBe('38.98°N, 76.94°W')
  })

  it('formats southern/eastern coordinates', () => {
    expect(formatCoords(-33.86, 151.21, 2)).toBe('33.86°S, 151.21°E')
  })
})

describe('wrapLongitude', () => {
  it('leaves in-range values alone', () => {
    expect(wrapLongitude(-76.94)).toBeCloseTo(-76.94)
  })

  it('wraps values beyond the antimeridian', () => {
    expect(wrapLongitude(190)).toBeCloseTo(-170)
    expect(wrapLongitude(-190)).toBeCloseTo(170)
    expect(wrapLongitude(540)).toBeCloseTo(-180)
  })
})
