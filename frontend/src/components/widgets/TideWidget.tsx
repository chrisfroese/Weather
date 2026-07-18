/** Tide widget: 48-hour predicted tide curve + next high/low table for the
 * nearest CO-OPS station. Data: NOAA CO-OPS Tides & Currents. */

import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { tidesNearest, tidesPredictions } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import WidgetFrame from './WidgetFrame'

const CURVE = '#38bdf8'

export default function TideWidget() {
  const { selected } = useLocationState()

  const station = useQuery({
    queryKey: ['tide-station', selected.lat, selected.lon],
    queryFn: () => tidesNearest(selected.lat, selected.lon),
    staleTime: 60 * 60 * 1000,
    retry: false,
  })
  const stationId = station.data?.data.id

  const curve = useQuery({
    queryKey: ['tide-curve', stationId],
    queryFn: () => tidesPredictions(stationId!, 'h'),
    enabled: stationId != null,
    staleTime: 30 * 60 * 1000,
  })
  const hilo = useQuery({
    queryKey: ['tide-hilo', stationId],
    queryFn: () => tidesPredictions(stationId!, 'hilo'),
    enabled: stationId != null,
    staleTime: 30 * 60 * 1000,
  })

  const inland = station.error != null
  const points = (curve.data?.data.predictions ?? []).map((p) => ({
    t: new Date(p.t).getTime(),
    ft: Number(p.v),
  }))
  const now = Date.now()
  const upcoming = (hilo.data?.data.predictions ?? [])
    .filter((p) => new Date(p.t).getTime() > now)
    .slice(0, 4)

  return (
    <WidgetFrame
      title={`Tides${station.data?.data.name ? ` — ${station.data.data.name}` : ''}`}
      meta={curve.data?.meta ?? station.data?.meta}
      isLoading={station.isLoading || (stationId != null && curve.isLoading)}
      error={inland ? null : ((curve.error ?? hilo.error) as Error | null)}
    >
      {inland && <p className="text-slate-500">No tide station within 300 km (inland location).</p>}
      {points.length > 0 && (
        <div>
          <p className="text-xs text-slate-400">
            Predicted water level, next 48 h (ft MLLW) ·{' '}
            {station.data?.data.distance_km} km away
          </p>
          <div className="mt-1 h-32">
            <ResponsiveContainer>
              <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(v: number) =>
                    new Date(v).toLocaleTimeString(undefined, { hour: 'numeric' })
                  }
                  stroke="#475569"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  width={32}
                  stroke="#475569"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                  labelStyle={{ color: '#94a3b8' }}
                  labelFormatter={(v) => new Date(Number(v)).toLocaleString()}
                  formatter={(value) => [`${value} ft`, 'Predicted']}
                />
                <ReferenceLine x={now} stroke="#94a3b8" strokeDasharray="3 3" />
                <Area
                  type="monotone"
                  dataKey="ft"
                  stroke={CURVE}
                  strokeWidth={2}
                  fill={CURVE}
                  fillOpacity={0.15}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <table className="mt-2 w-full text-xs">
            <caption className="sr-only">Upcoming high and low tides</caption>
            <tbody>
              {upcoming.map((p) => (
                <tr key={p.t} className="text-slate-300">
                  <td>{p.type === 'H' ? 'High' : 'Low'}</td>
                  <td>
                    {new Date(p.t).toLocaleString(undefined, {
                      weekday: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="text-right">{p.v} ft</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetFrame>
  )
}
