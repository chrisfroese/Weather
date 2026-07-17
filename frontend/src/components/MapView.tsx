/** MapLibre GL map: base map plus data layers (Phase 4: NWS alerts).
 *
 * Basemap: OpenFreeMap "liberty" vector style — free, no API key, suitable
 * for production per https://openfreemap.org/ (chosen over the retired
 * Stamen tiles, which now require a Stadia Maps key).
 */

import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { useQuery } from '@tanstack/react-query'
import { alertsRegion } from '../lib/api'
import type { AlertFeature } from '../lib/api'
import { SEVERITY_COLORS } from '../lib/alertColors'
import type { LayerConfig } from '../lib/layers'
import { nightPolygon } from '../lib/solar'
import { useLocationState } from '../context/LocationContext'

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function alertPopupHtml(feature: AlertFeature): string {
  const p = feature.properties
  const link = p['@id']
  return `
    <div style="max-width:260px;color:#0f172a;font-size:12px">
      <strong>${escapeHtml(p.event ?? 'Alert')}</strong>
      <span> (${escapeHtml(p.severity ?? 'Unknown')})</span>
      <p style="margin:4px 0">${escapeHtml(p.headline ?? '')}</p>
      ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noreferrer">Details at weather.gov</a>` : ''}
    </div>`
}

interface Props {
  layers: LayerConfig[]
}

export default function MapView({ layers }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markerRef = useRef<maplibregl.Marker | null>(null)
  const [ready, setReady] = useState(false)
  const { selected } = useLocationState()

  const alertsConfig = layers.find((l) => l.id === 'alerts')
  const { data: alerts } = useQuery({
    queryKey: ['alerts-region', selected.lat, selected.lon],
    queryFn: () => alertsRegion(selected.lat, selected.lon),
    enabled: alertsConfig?.enabled ?? false,
    refetchInterval: 5 * 60 * 1000,
    retry: false,
  })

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
    map.on('load', () => setReady(true))
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
      setReady(false)
    }
    // initial center only; later moves handled below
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

  // Alerts layer: color-coded fill by severity, click popover with source link.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const enabled = alertsConfig?.enabled ?? false
    const hasLayer = map.getLayer('alerts-fill') !== undefined

    if (!enabled) {
      if (hasLayer) {
        map.removeLayer('alerts-fill')
        map.removeLayer('alerts-line')
        map.removeSource('alerts')
      }
      return
    }

    const features = (alerts?.data.features ?? []).filter((f) => f.geometry != null)
    const collection = { type: 'FeatureCollection', features } as unknown as FeatureCollection

    const source = map.getSource('alerts') as maplibregl.GeoJSONSource | undefined
    if (source) {
      source.setData(collection)
    } else {
      map.addSource('alerts', { type: 'geojson', data: collection })
      const colorExpr: maplibregl.ExpressionSpecification = [
        'match',
        ['get', 'severity'],
        'Extreme', SEVERITY_COLORS.Extreme,
        'Severe', SEVERITY_COLORS.Severe,
        'Moderate', SEVERITY_COLORS.Moderate,
        'Minor', SEVERITY_COLORS.Minor,
        SEVERITY_COLORS.Unknown,
      ]
      map.addLayer({
        id: 'alerts-fill',
        type: 'fill',
        source: 'alerts',
        paint: { 'fill-color': colorExpr, 'fill-opacity': alertsConfig?.opacity ?? 0.35 },
      })
      map.addLayer({
        id: 'alerts-line',
        type: 'line',
        source: 'alerts',
        paint: { 'line-color': colorExpr, 'line-width': 1.5 },
      })
      map.on('click', 'alerts-fill', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(alertPopupHtml(feature as unknown as AlertFeature))
          .addTo(map)
      })
      map.on('mouseenter', 'alerts-fill', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'alerts-fill', () => {
        map.getCanvas().style.cursor = ''
      })
    }
    map.setPaintProperty('alerts-fill', 'fill-opacity', alertsConfig?.opacity ?? 0.35)
  }, [ready, alerts, alertsConfig])

  // Day/night terminator: computed locally (NOAA GML solar math), refreshed
  // every 5 minutes while enabled.
  const terminatorConfig = layers.find((l) => l.id === 'terminator')
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const enabled = terminatorConfig?.enabled ?? false

    if (!enabled) {
      if (map.getLayer('terminator-fill')) {
        map.removeLayer('terminator-fill')
        map.removeSource('terminator')
      }
      return
    }

    function apply() {
      const m = mapRef.current
      if (!m) return
      const feature = nightPolygon(new Date())
      const source = m.getSource('terminator') as maplibregl.GeoJSONSource | undefined
      if (source) {
        source.setData(feature)
      } else {
        m.addSource('terminator', { type: 'geojson', data: feature })
        m.addLayer({
          id: 'terminator-fill',
          type: 'fill',
          source: 'terminator',
          paint: { 'fill-color': '#1e1b4b', 'fill-opacity': terminatorConfig?.opacity ?? 0.3 },
        })
      }
      m.setPaintProperty('terminator-fill', 'fill-opacity', terminatorConfig?.opacity ?? 0.3)
    }

    apply()
    const timer = setInterval(apply, 5 * 60 * 1000)
    return () => clearInterval(timer)
  }, [ready, terminatorConfig])

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={`Map centered on ${selected.name}`}
      className="h-full min-h-[320px] w-full"
    />
  )
}
