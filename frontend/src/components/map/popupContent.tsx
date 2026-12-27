/** What each map layer's popup shows. Every popup has the same skeleton (the
 * marker's own color, a name, one leading figure, details, a source link) and
 * one element specific to its data. */

import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { usePlaceOffset } from '../../hooks/useHourlyForecast'
import {
  tidesPredictions,
  waterSeries,
  type AlertFeature,
  type FireHotspot,
  type FireIncident,
  type GageSite,
  type LightningFlash,
  type TideStation,
} from '../../lib/api'
import { severityColor } from '../../lib/alertColors'
import { AQI_BANDS, aqiCategory } from '../../lib/aqi'
import { FLOOD_COLORS } from '../../lib/flood'
import { parseWall, stampDayTime, toWall, wallDayTime } from '../../lib/placeTime'
import type { PublicSensor } from '../../lib/sensors'
import { siteName } from '../../lib/siteName'
import { formatTimestamp } from '../../lib/units'
import ScaleBar from '../charts/ScaleBar'
import { COLOR } from '../charts/chartKit'

export interface AirStation {
  name: string
  modeled: boolean
  aqi: number
  pollutants: { name: string; aqi: number }[]
}

export type PopupTarget =
  | { kind: 'alerts'; data: AlertFeature['properties'][] }
  | { kind: 'aqi'; data: AirStation }
  | { kind: 'lightning'; data: LightningFlash }
  | { kind: 'streamflow'; data: GageSite }
  | { kind: 'tides'; data: TideStation }
  | { kind: 'fires'; data: FireIncident }
  | { kind: 'hotspot'; data: FireHotspot }
  | { kind: 'sensors'; data: PublicSensor }

function Frame({
  color,
  title,
  subtitle,
  link,
  children,
}: {
  color: string
  title: string
  subtitle?: ReactNode
  link?: { href: string; label: string }
  children?: ReactNode
}) {
  return (
    <section aria-label={title}>
      <header className="flex gap-2 pr-6">
        <span
          aria-hidden="true"
          className="mt-1 size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-snug text-slate-50">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
      </header>
      {children && <div className="mt-2.5">{children}</div>}
      {link && (
        <a
          href={link.href}
          target="_blank"
          rel="noreferrer"
          className="mt-2.5 block border-t border-slate-700 pt-2 text-xs text-sky-400 hover:text-sky-300 hover:underline"
        >
          {link.label}
        </a>
      )}
    </section>
  )
}

function Figure({ value, children }: { value: string; children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-slate-200">
      <span className="text-2xl font-semibold leading-none text-slate-50">{value}</span>
      {children}
    </p>
  )
}

function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-slate-400">{label}</dt>
          <dd className="text-right tabular-nums text-slate-200">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function AlertPopup({ data: p }: { data: AlertFeature['properties'] }) {
  return (
    <Frame
      color={severityColor(p.severity)}
      title={p.event ?? 'Alert'}
      subtitle={`${p.severity && p.severity !== 'Unknown' ? `${p.severity}, until` : 'Until'} ${stampDayTime(p.ends ?? p.expires)}`}
      link={p['@id'] ? { href: p['@id'], label: 'View at weather.gov' } : undefined}
    >
      {p.areaDesc && (
        <p className="line-clamp-2 text-xs text-slate-300" title={p.areaDesc}>
          {p.areaDesc}
        </p>
      )}
      {(p.description || p.instruction) && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer font-medium text-slate-100">Read full alert</summary>
          <div className="mt-1.5 space-y-2 whitespace-pre-line text-slate-300">
            {p.description && <p>{p.description}</p>}
            {p.instruction && <p className="font-medium text-slate-100">{p.instruction}</p>}
          </div>
        </details>
      )}
    </Frame>
  )
}

function AirPopup({ data }: { data: AirStation }) {
  const category = aqiCategory(data.aqi)
  return (
    <Frame
      color={category.color}
      title={data.name}
      subtitle={data.modeled ? 'Modeled air quality index' : 'Air quality index'}
      link={
        data.modeled ? undefined : { href: 'https://www.airnow.gov/', label: 'View at airnow.gov' }
      }
    >
      <Figure value={String(Math.round(data.aqi))}>{category.label}</Figure>
      <ScaleBar value={data.aqi} bands={AQI_BANDS} />
      {data.pollutants.length > 0 && (
        <Details
          rows={data.pollutants.map((p) => [p.name, String(p.aqi)])}
        />
      )}
    </Frame>
  )
}

/** Week of discharge, drawn small. The caption carries the numbers. */
function FlowSparkline({ siteId }: { siteId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['water-series', siteId],
    queryFn: () => waterSeries(siteId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
  if (isLoading) return <div className="mt-2.5 h-15 animate-pulse rounded bg-slate-800" />

  const series = data?.data.value?.timeSeries?.find(
    (t) => t.variable?.variableCode?.[0]?.value === '00060',
  )
  const points = (series?.values?.[0]?.value ?? [])
    .filter((p) => p.value != null && p.dateTime)
    .map((p) => ({ t: Date.parse(p.dateTime!), v: Number(p.value) }))
    .filter((p) => p.v > -99_999)
  if (points.length < 2) return null

  const [W, H] = [240, 40]
  const start = points[0].t
  const span = points[points.length - 1].t - start || 1
  const values = points.map((p) => p.v)
  const min = Math.min(0, ...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const line = points
    .map((p) => `${(((p.t - start) / span) * W).toFixed(1)},${(H - ((p.v - min) / range) * H).toFixed(1)}`)
    .join(' ')
  return (
    <div className="mt-2.5">
      <svg
        viewBox={`0 -1 ${W} ${H + 2}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="block h-10 w-full"
      >
        <polygon points={`0,${H} ${line} ${W},${H}`} fill={COLOR.water} fillOpacity="0.12" />
        <polyline
          points={line}
          fill="none"
          stroke={COLOR.water}
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <p className="mt-1 text-xs text-slate-400">
        Past 7 days, {Math.min(...values).toLocaleString()} to {max.toLocaleString()} cfs
      </p>
    </div>
  )
}

/** USGS value, or null for blanks and its large negative "missing" codes. */
function reading(gage: GageSite, code: string): number | null {
  const raw = gage.values[code]?.value
  const value = Number(raw)
  return raw == null || raw === '' || !Number.isFinite(value) || value <= -99_999 ? null : value
}

function GagePopup({ data: gage }: { data: GageSite }) {
  const flow = reading(gage, '00060')
  const stage = reading(gage, '00065')
  const flood = gage.flood_category ?? ''
  const time = (flow != null ? gage.values['00060'] : gage.values['00065'])?.time
  const rows: [string, ReactNode][] = []
  if (flow != null && stage != null) rows.push(['Water height', `${stage.toLocaleString()} ft`])
  if (time) rows.push(['Measured', stampDayTime(time)])
  return (
    <Frame
      color={FLOOD_COLORS[flood] ?? '#38bdf8'}
      title={gage.name ? siteName(gage.name) : `Gage ${gage.site_id}`}
      subtitle={
        FLOOD_COLORS[flood] && (
          <span className="font-medium text-amber-300">Flood status: {flood}</span>
        )
      }
      link={{
        href: `https://waterdata.usgs.gov/monitoring-location/${gage.site_id}/`,
        label: `View gage ${gage.site_id} at USGS`,
      }}
    >
      {flow != null ? (
        <Figure value={flow.toLocaleString()}>cubic feet per second</Figure>
      ) : stage != null ? (
        <Figure value={stage.toLocaleString()}>feet of water</Figure>
      ) : (
        <p className="text-xs text-slate-400">No current reading.</p>
      )}
      {flow != null && <FlowSparkline siteId={gage.site_id} />}
      {rows.length > 0 && <Details rows={rows} />}
    </Frame>
  )
}

function TidePopup({ data: station }: { data: TideStation }) {
  const name = station.name ?? station.id
  const { offsetMin, isPending } = usePlaceOffset({ name, lat: station.lat!, lon: station.lon! })
  const { data, isLoading } = useQuery({
    queryKey: ['tide-hilo', station.id],
    queryFn: () => tidesPredictions(station.id, 'hilo'),
    staleTime: 30 * 60 * 1000,
    retry: false,
  })
  const now = toWall(Date.now(), offsetMin)
  const next = (data?.data.predictions ?? [])
    .map((p) => ({ t: parseWall(p.t), ft: Number(p.v), type: p.type }))
    .filter((p) => p.t > now)
    .slice(0, 4)
  return (
    <Frame
      color="#2dd4bf"
      title={`${name}${station.state ? `, ${station.state}` : ''}`}
      subtitle="Tide predictions"
      link={{
        href: `https://tidesandcurrents.noaa.gov/stationhome.html?id=${station.id}`,
        label: `View station ${station.id} at NOAA`,
      }}
    >
      {isLoading || isPending ? (
        <div className="h-24 animate-pulse rounded bg-slate-800" />
      ) : next.length === 0 ? (
        <p className="text-xs text-slate-400">No predictions for this station.</p>
      ) : (
        <>
          <p className="text-sm text-slate-200">
            <span className="font-semibold text-slate-50">
              {next[0].type === 'H' ? 'Rising' : 'Falling'}
            </span>{' '}
            until {wallDayTime(next[0].t)}
          </p>
          <table className="mt-2 w-full text-xs tabular-nums">
            <caption className="sr-only">Next high and low tides</caption>
            <tbody>
              {next.map((p) => (
                <tr key={p.t}>
                  <th scope="row" className="py-0.5 text-left font-medium text-slate-100">
                    {p.type === 'H' ? 'High' : 'Low'}
                  </th>
                  <td className="text-slate-300">{wallDayTime(p.t)}</td>
                  <td className="text-right text-slate-200">{p.ft.toFixed(1)} ft</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Frame>
  )
}

function IncidentPopup({ data: fire }: { data: FireIncident }) {
  const contained = fire.percent_contained
  return (
    <Frame
      color="#dc2626"
      title={fire.name ?? 'Unnamed fire'}
      subtitle={
        fire.discovered
          ? `Discovered ${new Date(fire.discovered).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
          : 'Wildfire incident'
      }
      link={{ href: 'https://inciweb.wildfire.gov/', label: 'Find updates on InciWeb' }}
    >
      {fire.acres != null ? (
        <Figure value={fire.acres.toLocaleString()}>{fire.acres === 1 ? 'acre' : 'acres'}</Figure>
      ) : (
        <p className="text-sm text-slate-300">Size not reported</p>
      )}
      {contained != null ? (
        <div className="mt-2.5">
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-red-950">
            <div
              className="h-full bg-slate-300"
              style={{ width: `${Math.min(100, Math.max(0, contained))}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-300">{contained}% contained</p>
        </div>
      ) : (
        <p className="mt-1 text-xs text-slate-400">Containment not reported</p>
      )}
    </Frame>
  )
}

const CONFIDENCE: Record<string, string> = { l: 'Low', n: 'Normal', h: 'High' }

function HotspotPopup({ data: h }: { data: FireHotspot }) {
  const time = h.acq_time?.padStart(4, '0')
  const seen =
    h.acq_date && time
      ? formatTimestamp(`${h.acq_date}T${time.slice(0, 2)}:${time.slice(2)}:00Z`)
      : null
  const confidence = h.confidence && (CONFIDENCE[h.confidence] ?? `${h.confidence}%`)
  const rows: [string, ReactNode][] = []
  if (seen) rows.push(['Detected', seen])
  if (confidence) rows.push(['Confidence', confidence])
  return (
    <Frame
      color="#fb923c"
      title="Satellite hotspot"
      subtitle="Heat seen from orbit, not a confirmed fire"
      link={{ href: 'https://firms.modaps.eosdis.nasa.gov/map/', label: 'View NASA fire map' }}
    >
      {h.frp && <Figure value={Number(h.frp).toLocaleString()}>megawatts of heat</Figure>}
      {rows.length > 0 && <Details rows={rows} />}
    </Frame>
  )
}

function LightningPopup({ data: flash }: { data: LightningFlash }) {
  const minutes = Math.max(0, Math.round((Date.now() - flash.time * 1000) / 60_000))
  return (
    <Frame color="#fde047" title="Lightning flash" subtitle="Seen by NOAA’s GOES satellite">
      <Figure value={String(minutes)}>{minutes === 1 ? 'minute ago' : 'minutes ago'}</Figure>
    </Frame>
  )
}

function SensorPopup({ data: sensor }: { data: PublicSensor }) {
  const readings = Object.entries(sensor.last_reading ?? {}).filter(([key]) => key !== '_ts')
  return (
    <Frame color="#a3e635" title={sensor.name} subtitle={sensor.sensor_type}>
      {sensor.last_error && <p className="text-xs text-amber-300">{sensor.last_error}</p>}
      {readings.length > 0 ? (
        <Details
          rows={readings.map(([key, value]) => [
            key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' '),
            value == null ? '–' : typeof value === 'number' ? value.toLocaleString() : String(value),
          ])}
        />
      ) : (
        !sensor.last_error && <p className="text-xs text-slate-400">Waiting for its first reading.</p>
      )}
      {sensor.last_polled_at != null && (
        <p className="mt-2 text-xs text-slate-400">
          Checked {formatTimestamp(sensor.last_polled_at)}
        </p>
      )}
    </Frame>
  )
}

export default function PopupContent({ target }: { target: PopupTarget }) {
  switch (target.kind) {
    case 'alerts':
      return (
        <div className="space-y-4">
          {target.data.map((alert, i) => (
            <AlertPopup key={alert['@id'] ?? i} data={alert} />
          ))}
        </div>
      )
    case 'aqi':
      return <AirPopup data={target.data} />
    case 'lightning':
      return <LightningPopup data={target.data} />
    case 'streamflow':
      return <GagePopup data={target.data} />
    case 'tides':
      return <TidePopup data={target.data} />
    case 'fires':
      return <IncidentPopup data={target.data} />
    case 'hotspot':
      return <HotspotPopup data={target.data} />
    case 'sensors':
      return <SensorPopup data={target.data} />
  }
}
