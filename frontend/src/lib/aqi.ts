/** EPA AQI category scale. Category names are always rendered as text next
 * to the color so meaning never relies on color alone. */

export interface AQICategory {
  label: string
  color: string
}

export function aqiCategory(aqi: number): AQICategory {
  if (aqi <= 50) return { label: 'Good', color: '#4ade80' }
  if (aqi <= 100) return { label: 'Moderate', color: '#facc15' }
  if (aqi <= 150) return { label: 'Unhealthy for sensitive groups', color: '#fb923c' }
  if (aqi <= 200) return { label: 'Unhealthy', color: '#f87171' }
  if (aqi <= 300) return { label: 'Very unhealthy', color: '#c084fc' }
  return { label: 'Hazardous', color: '#9f1239' }
}
