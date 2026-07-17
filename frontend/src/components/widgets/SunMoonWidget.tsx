/** Sun & moon widget: rise/set/transit times and moon phase.
 * Data: USNO AA API via backend. If USNO is down (it has a history of long
 * outages), falls back to client-side NOAA-GML-style solar math for sun
 * times; moon data is then unavailable. */

import { useQuery } from '@tanstack/react-query'
import { astroOneDay } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
import { sunTimes } from '../../lib/solar'
import WidgetFrame from './WidgetFrame'

const PHASE_ICONS: Record<string, string> = {
  'New Moon': '🌑',
  'Waxing Crescent': '🌒',
  'First Quarter': '🌓',
  'Waxing Gibbous': '🌔',
  'Full Moon': '🌕',
  'Waning Gibbous': '🌖',
  'Last Quarter': '🌗',
  'Waning Crescent': '🌘',
}

function findTime(rows: { phen: string; time: string }[] | undefined, phen: string): string {
  return rows?.find((r) => r.phen === phen)?.time?.slice(0, 5) ?? '—'
}

const utcClock = (d: Date | null) =>
  d
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : '—'

export default function SunMoonWidget() {
  const { selected } = useLocationState()
  const { data, isLoading, error } = useQuery({
    queryKey: ['astro', selected.lat, selected.lon],
    queryFn: () => astroOneDay(selected.lat, selected.lon),
    staleTime: 60 * 60 * 1000,
    retry: 1,
  })

  const astro = data?.data.properties?.data
  const fallback = error ? sunTimes(new Date(), selected.lat, selected.lon) : null

  return (
    <WidgetFrame
      title="Sun & moon"
      meta={data?.meta}
      isLoading={isLoading}
      error={fallback ? null : (error as Error | null)}
    >
      {astro && (
        <div className="space-y-2">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="text-slate-500">Sunrise / sunset</dt>
            <dd>
              ☀️ {findTime(astro.sundata, 'Rise')} / {findTime(astro.sundata, 'Set')}
            </dd>
            <dt className="text-slate-500">Civil twilight</dt>
            <dd>
              {findTime(astro.sundata, 'Begin Civil Twilight')} /{' '}
              {findTime(astro.sundata, 'End Civil Twilight')}
            </dd>
            <dt className="text-slate-500">Moonrise / moonset</dt>
            <dd>
              {PHASE_ICONS[astro.curphase ?? ''] ?? '🌙'} {findTime(astro.moondata, 'Rise')} /{' '}
              {findTime(astro.moondata, 'Set')}
            </dd>
            <dt className="text-slate-500">Moon phase</dt>
            <dd>
              {astro.curphase ?? '—'}
              {astro.fracillum ? ` · ${astro.fracillum} lit` : ''}
            </dd>
          </dl>
        </div>
      )}
      {fallback && (
        <div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="text-slate-500">Sunrise / sunset</dt>
            <dd>
              ☀️ {utcClock(fallback.sunriseUtc)} / {utcClock(fallback.sunsetUtc)}
            </dd>
          </dl>
          <p className="mt-2 text-xs text-amber-400">
            USNO unavailable — sun times computed locally (NOAA GML method); moon data offline.
          </p>
        </div>
      )}
    </WidgetFrame>
  )
}
