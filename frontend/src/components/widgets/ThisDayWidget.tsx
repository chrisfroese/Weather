/** "This day in prior years": today's date across the past 5 years.
 * Data: Open-Meteo ERA5 archive via backend (cached 24 h per year). */

import { useQuery } from '@tanstack/react-query'
import { historyThisDay } from '../../lib/api'
import type { Place } from '../../lib/location'
import { cToF } from '../../lib/units'
import WidgetFrame from './WidgetFrame'

export default function ThisDayWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['history-this-day', place.lat, place.lon],
    queryFn: () => historyThisDay(place.lat, place.lon),
    staleTime: 24 * 60 * 60 * 1000,
  })

  const rows = data?.data ?? []

  return (
    <WidgetFrame
      title="This day in prior years"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {rows.length > 0 ? (
        <table className="w-full text-xs">
          <caption className="sr-only">
            High/low temperature and precipitation on this date in prior years
          </caption>
          <thead>
            <tr className="text-left text-slate-500">
              <th scope="col" className="font-normal">Year</th>
              <th scope="col" className="font-normal">High</th>
              <th scope="col" className="font-normal">Low</th>
              <th scope="col" className="font-normal">Precip</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.date} className="text-slate-300">
                <td>{row.date.slice(0, 4)}</td>
                <td>{row.tmax_c != null ? `${Math.round(cToF(row.tmax_c))}°F` : '—'}</td>
                <td>{row.tmin_c != null ? `${Math.round(cToF(row.tmin_c))}°F` : '—'}</td>
                <td>{row.precip_mm != null ? `${row.precip_mm.toFixed(1)} mm` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        !isLoading && <p className="text-slate-500">No archive data for this date.</p>
      )}
    </WidgetFrame>
  )
}
