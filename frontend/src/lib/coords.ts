/** Coordinate helpers shared by the map, widgets, and location search. */

/** Format a lat/lon pair for display, e.g. "38.9800°N, 76.9400°W". */
export function formatCoords(lat: number, lon: number, decimals = 4): string {
  const latHemi = lat >= 0 ? 'N' : 'S'
  const lonHemi = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(decimals)}°${latHemi}, ${Math.abs(lon).toFixed(decimals)}°${lonHemi}`
}

/** Clamp a longitude into [-180, 180), wrapping values from continuous map panning. */
export function wrapLongitude(lon: number): number {
  const wrapped = ((lon + 180) % 360 + 360) % 360 - 180
  return wrapped
}
