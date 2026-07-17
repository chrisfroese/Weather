/** Solar position math (Meeus-style approximations, as used by the NOAA GML
 * solar calculator, https://gml.noaa.gov/grad/solcalc/). Powers the map's
 * day/night terminator and the client-side sunrise/sunset fallback used
 * when the USNO API is unavailable. Accuracy ~1 minute for |lat| < 72°. */

const DEG = Math.PI / 180

/** Days since J2000.0 epoch. */
function daysSinceJ2000(date: Date): number {
  return date.getTime() / 86_400_000 - 10957.5
}

interface SunPosition {
  declinationDeg: number
  rightAscensionDeg: number
  /** Greenwich mean sidereal time, degrees. */
  gmstDeg: number
  equationOfTimeMin: number
}

export function sunPosition(date: Date): SunPosition {
  const n = daysSinceJ2000(date)
  const meanLongitude = ((280.46 + 0.9856474 * n) % 360 + 360) % 360
  const meanAnomaly = (357.528 + 0.9856003 * n) * DEG
  const eclipticLongitude =
    (meanLongitude + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * DEG
  const obliquity = (23.439 - 0.0000004 * n) * DEG

  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude))
  let rightAscension =
    Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude)) /
    DEG
  rightAscension = ((rightAscension % 360) + 360) % 360

  const gmst = (((280.46061837 + 360.98564736629 * n) % 360) + 360) % 360
  // apparent solar time vs mean time, minutes
  let eqTimeDeg = meanLongitude - rightAscension
  if (eqTimeDeg > 180) eqTimeDeg -= 360
  if (eqTimeDeg < -180) eqTimeDeg += 360

  return {
    declinationDeg: declination / DEG,
    rightAscensionDeg: rightAscension,
    gmstDeg: gmst,
    equationOfTimeMin: eqTimeDeg * 4,
  }
}

/** Longitude/latitude directly beneath the sun. */
export function subsolarPoint(date: Date): { lat: number; lon: number } {
  const { declinationDeg, rightAscensionDeg, gmstDeg } = sunPosition(date)
  let lon = rightAscensionDeg - gmstDeg
  lon = ((lon + 180) % 360 + 360) % 360 - 180
  return { lat: declinationDeg, lon }
}

/** GeoJSON polygon covering the night hemisphere at `date`.
 * Terminator latitude at hour angle H: φ = atan(-cos H / tan δ). */
export function nightPolygon(date: Date): GeoJSON.Feature<GeoJSON.Polygon> {
  const { declinationDeg, rightAscensionDeg, gmstDeg } = sunPosition(date)
  const deltaRad = declinationDeg * DEG
  const ring: [number, number][] = []
  for (let lng = -180; lng <= 180; lng += 2) {
    const hourAngle = (gmstDeg + lng - rightAscensionDeg) * DEG
    const phi = Math.atan(-Math.cos(hourAngle) / Math.tan(deltaRad)) / DEG
    ring.push([lng, phi])
  }
  // close over the pole opposite the sun
  const nightPole = declinationDeg > 0 ? -90 : 90
  ring.push([180, nightPole], [-180, nightPole], ring[0])
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  }
}

export interface SunTimes {
  sunriseUtc: Date | null
  sunsetUtc: Date | null
  solarNoonUtc: Date
  polar: 'day' | 'night' | null
}

/** Sunrise/sunset (UTC) for the calendar date of `date` at lat/lon. */
export function sunTimes(date: Date, lat: number, lon: number): SunTimes {
  const noonGuess = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12),
  )
  const { declinationDeg, equationOfTimeMin } = sunPosition(noonGuess)
  const solarNoonMin = 720 - 4 * lon - equationOfTimeMin
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  const solarNoonUtc = new Date(midnight + solarNoonMin * 60_000)

  const latRad = lat * DEG
  const deltaRad = declinationDeg * DEG
  // zenith 90.833° accounts for refraction + solar radius
  const cosH =
    Math.cos(90.833 * DEG) / (Math.cos(latRad) * Math.cos(deltaRad)) -
    Math.tan(latRad) * Math.tan(deltaRad)

  if (cosH > 1) return { sunriseUtc: null, sunsetUtc: null, solarNoonUtc, polar: 'night' }
  if (cosH < -1) return { sunriseUtc: null, sunsetUtc: null, solarNoonUtc, polar: 'day' }

  const hourAngleMin = (Math.acos(cosH) / DEG) * 4
  return {
    sunriseUtc: new Date(midnight + (solarNoonMin - hourAngleMin) * 60_000),
    sunsetUtc: new Date(midnight + (solarNoonMin + hourAngleMin) * 60_000),
    solarNoonUtc,
    polar: null,
  }
}
