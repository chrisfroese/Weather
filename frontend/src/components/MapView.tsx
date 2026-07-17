/** MapLibre GL base map centered on the selected location.
 *
 * Basemap: OpenFreeMap "liberty" vector style — free, no API key, suitable
 * for production per https://openfreemap.org/ (chosen over the retired
 * Stamen tiles, which now require a Stadia Maps key). Attribution for
 * OpenFreeMap/OpenMapTiles/OSM is rendered by MapLibre's control.
 */

import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import { useLocationState } from '../context/LocationContext'

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markerRef = useRef<maplibregl.Marker | null>(null)
  const { selected } = useLocationState()

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [selected.lon, selected.lat],
      zoom: 9,
      attributionControl: { compact: false },
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // initial center only; later moves are handled by the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.flyTo({ center: [selected.lon, selected.lat], zoom: 9 })
    if (!markerRef.current) {
      markerRef.current = new maplibregl.Marker({ color: '#0ea5e9' })
        .setLngLat([selected.lon, selected.lat])
        .addTo(map)
    } else {
      markerRef.current.setLngLat([selected.lon, selected.lat])
    }
  }, [selected])

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={`Map centered on ${selected.name}`}
      className="h-full min-h-[320px] w-full"
    />
  )
}
