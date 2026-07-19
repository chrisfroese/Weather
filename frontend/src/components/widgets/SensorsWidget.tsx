/** Local sensors widget: latest readings from the user's own configured
 * sensor endpoints (see /admin). Data: backend sensor poller. */

import { useQuery } from '@tanstack/react-query'
import { NavLink } from 'react-router-dom'
import { sensorsPublic } from '../../lib/sensors'
import type { Place } from '../../lib/location'
import { formatTimestamp } from '../../lib/units'
import WidgetFrame from './WidgetFrame'

export default function SensorsWidget(_props: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['sensors'],
    queryFn: sensorsPublic,
    refetchInterval: 60 * 1000,
  })

  const sensors = data ?? []

  return (
    <WidgetFrame title="Local sensors" isLoading={isLoading} error={error as Error | null}>
      {sensors.length === 0 ? (
        <p className="text-slate-500">
          No sensors configured —{' '}
          <NavLink to="/admin" className="text-sky-400 underline">
            add one in the admin
          </NavLink>
          .
        </p>
      ) : (
        <ul className="space-y-2 text-xs">
          {sensors.map((sensor) => (
            <li key={sensor.id} className="rounded border border-slate-700 p-2">
              <p className="flex items-baseline justify-between">
                <span className="font-medium text-slate-200">{sensor.name}</span>
                <span className="text-slate-500">{sensor.sensor_type}</span>
              </p>
              {sensor.last_error ? (
                <p className="mt-1 text-amber-400">⚠ {sensor.last_error}</p>
              ) : sensor.last_reading ? (
                <dl className="mt-1 grid grid-cols-2 gap-x-2">
                  {Object.entries(sensor.last_reading)
                    .filter(([key]) => key !== '_ts')
                    .map(([key, value]) => (
                      <div key={key} className="contents">
                        <dt className="text-slate-500">{key}</dt>
                        <dd>{value == null ? '—' : String(value)}</dd>
                      </div>
                    ))}
                </dl>
              ) : (
                <p className="mt-1 text-slate-500">awaiting first poll…</p>
              )}
              {sensor.last_polled_at != null && (
                <p className="mt-1 text-[10px] text-slate-500">
                  polled {formatTimestamp(sensor.last_polled_at)}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </WidgetFrame>
  )
}
