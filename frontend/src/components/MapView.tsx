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
import {
  airCurrent,
  alertsRegion,
  fireHotspots,
  fireIncidents,
  lightningFlashes,
  tidesStations,
  waterGages,
} from '../lib/api'
import { sensorsPublic } from '../lib/sensors'
import type { AlertFeature } from '../lib/api'
import { SEVERITY_COLORS } from '../lib/alertColors'
import { aqiCategory } from '../lib/aqi'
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
    // respect prefers-reduced-motion: jump instead of animated fly
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      map.jumpTo({ center: [selected.lon, selected.lat], zoom: 9 })
    } else {
      map.flyTo({ center: [selected.lon, selected.lat], zoom: 9 })
    }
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

  // AQI layer: monitoring-station circles (AirNow) or a single modeled
  // value at the selected point (Open-Meteo fallback), EPA color scale.
  const aqiConfig = layers.find((l) => l.id === 'aqi')
  const { data: air } = useQuery({
    queryKey: ['air-current', selected.lat, selected.lon],
    queryFn: () => airCurrent(selected.lat, selected.lon),
    enabled: aqiConfig?.enabled ?? false,
    refetchInterval: 5 * 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!(aqiConfig?.enabled ?? false)) {
      if (map.getLayer('aqi-circles')) {
        map.removeLayer('aqi-circles')
        map.removeSource('aqi')
      }
      return
    }
    const features: GeoJSON.Feature[] = []
    if (air) {
      if (Array.isArray(air.data)) {
        for (const o of air.data) {
          if (o.Latitude == null || o.Longitude == null || o.AQI == null) continue
          features.push({
            type: 'Feature',
            properties: {
              aqi: o.AQI,
              label: `${o.ParameterName}: AQI ${o.AQI} (${o.Category?.Name ?? ''}) — ${o.SiteName ?? o.ReportingArea ?? ''}`,
              color: aqiCategory(o.AQI).color,
            },
            geometry: { type: 'Point', coordinates: [o.Longitude, o.Latitude] },
          })
        }
      } else if (air.data.current?.us_aqi != null) {
        const aqi = Number(air.data.current.us_aqi)
        features.push({
          type: 'Feature',
          properties: {
            aqi,
            label: `Modeled AQI ${aqi} (${aqiCategory(aqi).label}) — Open-Meteo/CAMS`,
            color: aqiCategory(aqi).color,
          },
          geometry: { type: 'Point', coordinates: [selected.lon, selected.lat] },
        })
      }
    }
    const collection = { type: 'FeatureCollection', features } as FeatureCollection
    const source = map.getSource('aqi') as maplibregl.GeoJSONSource | undefined
    if (source) {
      source.setData(collection)
    } else {
      map.addSource('aqi', { type: 'geojson', data: collection })
      map.addLayer({
        id: 'aqi-circles',
        type: 'circle',
        source: 'aqi',
        paint: {
          'circle-radius': 10,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1.5,
          'circle-opacity': aqiConfig?.opacity ?? 0.85,
        },
      })
      map.on('click', 'aqi-circles', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="color:#0f172a;font-size:12px">${escapeHtml(
              String(feature.properties?.label ?? ''),
            )}<br/><a href="https://www.airnow.gov/" target="_blank" rel="noreferrer">airnow.gov</a></div>`,
          )
          .addTo(map)
      })
    }
    map.setPaintProperty('aqi-circles', 'circle-opacity', aqiConfig?.opacity ?? 0.85)
  }, [ready, air, aqiConfig, selected])

  // Lightning layer: GLM flashes in a wide box around the location, colored
  // by age (bright = recent). Refreshes every 60 s.
  const lightningConfig = layers.find((l) => l.id === 'lightning')
  const { data: flashes } = useQuery({
    queryKey: ['lightning-flashes', Math.round(selected.lat), Math.round(selected.lon)],
    queryFn: () =>
      lightningFlashes(selected.lon - 10, selected.lat - 8, selected.lon + 10, selected.lat + 8),
    enabled: lightningConfig?.enabled ?? false,
    refetchInterval: 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!(lightningConfig?.enabled ?? false)) {
      if (map.getLayer('lightning-circles')) {
        map.removeLayer('lightning-circles')
        map.removeSource('lightning')
      }
      return
    }
    const now = Date.now() / 1000
    const features: GeoJSON.Feature[] = (flashes?.data.flashes ?? []).map((f) => ({
      type: 'Feature',
      properties: { ageMin: (now - f.time) / 60 },
      geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
    }))
    const collection = { type: 'FeatureCollection', features } as FeatureCollection
    const source = map.getSource('lightning') as maplibregl.GeoJSONSource | undefined
    if (source) {
      source.setData(collection)
    } else {
      map.addSource('lightning', { type: 'geojson', data: collection })
      map.addLayer({
        id: 'lightning-circles',
        type: 'circle',
        source: 'lightning',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'ageMin'], 0, 4, 60, 2],
          'circle-color': [
            'interpolate',
            ['linear'],
            ['get', 'ageMin'],
            0, '#fde047',
            20, '#fb923c',
            60, '#64748b',
          ],
          'circle-opacity': lightningConfig?.opacity ?? 0.9,
        },
      })
    }
    map.setPaintProperty('lightning-circles', 'circle-opacity', lightningConfig?.opacity ?? 0.9)
  }, [ready, flashes, lightningConfig])

  // Streamflow gages: circles colored by NWPS flood category.
  const streamflowConfig = layers.find((l) => l.id === 'streamflow')
  const { data: gages } = useQuery({
    queryKey: ['water-gages-map', Math.round(selected.lat * 2), Math.round(selected.lon * 2)],
    queryFn: () =>
      waterGages(selected.lon - 1, selected.lat - 1, selected.lon + 1, selected.lat + 1),
    enabled: streamflowConfig?.enabled ?? false,
    refetchInterval: 5 * 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!(streamflowConfig?.enabled ?? false)) {
      if (map.getLayer('gage-circles')) {
        map.removeLayer('gage-circles')
        map.removeSource('gages')
      }
      return
    }
    const floodColors: Record<string, string> = {
      action: '#facc15',
      minor: '#fb923c',
      moderate: '#f87171',
      major: '#c084fc',
    }
    const features: GeoJSON.Feature[] = (gages?.data ?? [])
      .filter((g) => g.lat != null && g.lon != null)
      .map((g) => ({
        type: 'Feature',
        properties: {
          color: floodColors[g.flood_category ?? ''] ?? '#38bdf8',
          label: `${g.name ?? g.site_id} — discharge ${g.values['00060']?.value ?? '—'} cfs, stage ${g.values['00065']?.value ?? '—'} ft${g.flood_category ? `, status: ${g.flood_category}` : ''}`,
          url: `https://waterdata.usgs.gov/monitoring-location/${g.site_id}/`,
        },
        geometry: { type: 'Point', coordinates: [g.lon!, g.lat!] },
      }))
    const collection = { type: 'FeatureCollection', features } as FeatureCollection
    const source = map.getSource('gages') as maplibregl.GeoJSONSource | undefined
    if (source) {
      source.setData(collection)
    } else {
      map.addSource('gages', { type: 'geojson', data: collection })
      map.addLayer({
        id: 'gage-circles',
        type: 'circle',
        source: 'gages',
        paint: {
          'circle-radius': 6,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1,
          'circle-opacity': streamflowConfig?.opacity ?? 0.9,
        },
      })
      map.on('click', 'gage-circles', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="color:#0f172a;font-size:12px;max-width:240px">${escapeHtml(
              String(feature.properties?.label ?? ''),
            )}<br/><a href="${escapeHtml(String(feature.properties?.url ?? ''))}" target="_blank" rel="noreferrer">USGS gage page</a></div>`,
          )
          .addTo(map)
      })
    }
    map.setPaintProperty('gage-circles', 'circle-opacity', streamflowConfig?.opacity ?? 0.9)
  }, [ready, gages, streamflowConfig])

  // Tide stations: CO-OPS water-level station markers.
  const tidesConfig = layers.find((l) => l.id === 'tides')
  const { data: stations } = useQuery({
    queryKey: ['tide-stations'],
    queryFn: tidesStations,
    enabled: tidesConfig?.enabled ?? false,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!(tidesConfig?.enabled ?? false)) {
      if (map.getLayer('tide-circles')) {
        map.removeLayer('tide-circles')
        map.removeSource('tides')
      }
      return
    }
    const features: GeoJSON.Feature[] = (stations?.data ?? [])
      .filter((s) => s.lat != null && s.lon != null)
      .map((s) => ({
        type: 'Feature',
        properties: {
          label: `${s.name}${s.state ? `, ${s.state}` : ''} (station ${s.id})`,
          url: `https://tidesandcurrents.noaa.gov/stationhome.html?id=${s.id}`,
        },
        geometry: { type: 'Point', coordinates: [s.lon!, s.lat!] },
      }))
    const collection = { type: 'FeatureCollection', features } as FeatureCollection
    const source = map.getSource('tides') as maplibregl.GeoJSONSource | undefined
    if (source) {
      source.setData(collection)
    } else {
      map.addSource('tides', { type: 'geojson', data: collection })
      map.addLayer({
        id: 'tide-circles',
        type: 'circle',
        source: 'tides',
        paint: {
          'circle-radius': 5,
          'circle-color': '#2dd4bf',
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1,
          'circle-opacity': tidesConfig?.opacity ?? 0.9,
        },
      })
      map.on('click', 'tide-circles', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="color:#0f172a;font-size:12px">${escapeHtml(
              String(feature.properties?.label ?? ''),
            )}<br/><a href="${escapeHtml(String(feature.properties?.url ?? ''))}" target="_blank" rel="noreferrer">tidesandcurrents.noaa.gov</a></div>`,
          )
          .addTo(map)
      })
    }
    map.setPaintProperty('tide-circles', 'circle-opacity', tidesConfig?.opacity ?? 0.9)
  }, [ready, stations, tidesConfig])

  // Fires: FIRMS hotspot dots (sized by fire radiative power) + NIFC
  // incident markers with detail popovers.
  const firesConfig = layers.find((l) => l.id === 'fires')
  const firesEnabled = firesConfig?.enabled ?? false
  const { data: hotspots } = useQuery({
    queryKey: ['fire-hotspots', Math.round(selected.lat), Math.round(selected.lon)],
    queryFn: () =>
      fireHotspots(selected.lon - 1.5, selected.lat - 1.5, selected.lon + 1.5, selected.lat + 1.5),
    enabled: firesEnabled,
    refetchInterval: 15 * 60 * 1000,
    retry: false,
  })
  const { data: fireIncidentData } = useQuery({
    queryKey: ['fire-incidents', Math.round(selected.lat), Math.round(selected.lon)],
    queryFn: () =>
      fireIncidents(selected.lon - 1.5, selected.lat - 1.5, selected.lon + 1.5, selected.lat + 1.5),
    enabled: firesEnabled,
    staleTime: 30 * 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!firesEnabled) {
      if (map.getLayer('fire-hotspot-circles')) {
        map.removeLayer('fire-hotspot-circles')
        map.removeSource('fire-hotspots')
      }
      if (map.getLayer('fire-incident-circles')) {
        map.removeLayer('fire-incident-circles')
        map.removeSource('fire-incidents')
      }
      return
    }
    const opacity = firesConfig?.opacity ?? 0.9

    const hotspotFeatures: GeoJSON.Feature[] = (hotspots?.data ?? [])
      .filter((h) => h.latitude && h.longitude)
      .map((h) => ({
        type: 'Feature',
        properties: { frp: Number(h.frp ?? 0) },
        geometry: {
          type: 'Point',
          coordinates: [Number(h.longitude), Number(h.latitude)],
        },
      }))
    const hotspotCollection = {
      type: 'FeatureCollection',
      features: hotspotFeatures,
    } as FeatureCollection
    const hotspotSource = map.getSource('fire-hotspots') as maplibregl.GeoJSONSource | undefined
    if (hotspotSource) {
      hotspotSource.setData(hotspotCollection)
    } else {
      map.addSource('fire-hotspots', { type: 'geojson', data: hotspotCollection })
      map.addLayer({
        id: 'fire-hotspot-circles',
        type: 'circle',
        source: 'fire-hotspots',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'frp'], 0, 3, 100, 9],
          'circle-color': '#fb923c',
          'circle-stroke-color': '#7c2d12',
          'circle-stroke-width': 1,
          'circle-opacity': opacity,
        },
      })
    }

    const incidentFeatures: GeoJSON.Feature[] = (fireIncidentData?.data ?? [])
      .filter((f) => f.lat != null && f.lon != null)
      .map((f) => ({
        type: 'Feature',
        properties: {
          label: `${f.name ?? 'Incident'} — ${f.acres ?? '?'} acres, ${f.percent_contained ?? '?'}% contained`,
        },
        geometry: { type: 'Point', coordinates: [f.lon!, f.lat!] },
      }))
    const incidentCollection = {
      type: 'FeatureCollection',
      features: incidentFeatures,
    } as FeatureCollection
    const incidentSource = map.getSource('fire-incidents') as maplibregl.GeoJSONSource | undefined
    if (incidentSource) {
      incidentSource.setData(incidentCollection)
    } else {
      map.addSource('fire-incidents', { type: 'geojson', data: incidentCollection })
      map.addLayer({
        id: 'fire-incident-circles',
        type: 'circle',
        source: 'fire-incidents',
        paint: {
          'circle-radius': 8,
          'circle-color': '#dc2626',
          'circle-stroke-color': '#fef3c7',
          'circle-stroke-width': 2,
          'circle-opacity': opacity,
        },
      })
      map.on('click', 'fire-incident-circles', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="color:#0f172a;font-size:12px;max-width:240px">🔥 ${escapeHtml(
              String(feature.properties?.label ?? ''),
            )}<br/><a href="https://inciweb.wildfire.gov/" target="_blank" rel="noreferrer">InciWeb incident info</a></div>`,
          )
          .addTo(map)
      })
    }
    map.setPaintProperty('fire-hotspot-circles', 'circle-opacity', opacity)
    map.setPaintProperty('fire-incident-circles', 'circle-opacity', opacity)
  }, [ready, hotspots, fireIncidentData, firesConfig, firesEnabled])

  // Local sensors: markers with latest readings from the user's endpoints.
  const sensorsConfig = layers.find((l) => l.id === 'sensors')
  const { data: sensors } = useQuery({
    queryKey: ['sensors'],
    queryFn: sensorsPublic,
    enabled: sensorsConfig?.enabled ?? false,
    refetchInterval: 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!(sensorsConfig?.enabled ?? false)) {
      if (map.getLayer('sensor-circles')) {
        map.removeLayer('sensor-circles')
        map.removeSource('sensors')
      }
      return
    }
    const features: GeoJSON.Feature[] = (sensors ?? []).map((sensor) => ({
      type: 'Feature',
      properties: {
        label: `${sensor.name} (${sensor.sensor_type}) — ${
          sensor.last_reading
            ? Object.entries(sensor.last_reading)
                .filter(([k]) => k !== '_ts')
                .map(([k, v]) => `${k}: ${String(v)}`)
                .join(', ')
            : 'no data yet'
        }`,
      },
      geometry: { type: 'Point', coordinates: [sensor.lon, sensor.lat] },
    }))
    const collection = { type: 'FeatureCollection', features } as FeatureCollection
    const source = map.getSource('sensors') as maplibregl.GeoJSONSource | undefined
    if (source) {
      source.setData(collection)
    } else {
      map.addSource('sensors', { type: 'geojson', data: collection })
      map.addLayer({
        id: 'sensor-circles',
        type: 'circle',
        source: 'sensors',
        paint: {
          'circle-radius': 7,
          'circle-color': '#a3e635',
          'circle-stroke-color': '#1a2e05',
          'circle-stroke-width': 1.5,
          'circle-opacity': sensorsConfig?.opacity ?? 0.9,
        },
      })
      map.on('click', 'sensor-circles', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="color:#0f172a;font-size:12px;max-width:240px">📡 ${escapeHtml(
              String(feature.properties?.label ?? ''),
            )}</div>`,
          )
          .addTo(map)
      })
    }
    map.setPaintProperty('sensor-circles', 'circle-opacity', sensorsConfig?.opacity ?? 0.9)
  }, [ready, sensors, sensorsConfig])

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
