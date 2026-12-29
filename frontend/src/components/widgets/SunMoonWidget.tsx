/** Sun & moon widget: today as a 24-hour bar of night, twilight and daylight,
 * plus moon times and phase. Data: USNO AA API via backend. If USNO is down
 * (it has a history of long outages), falls back to client-side
 * NOAA-GML-style solar math for sun times; moon data is then unavailable. */

import { useQuery } from '@tanstack/react-query'
import { usePlaceOffset } from '../../hooks/useHourlyForecast'
import { astroOneDay, type USNOPhenomenon } from '../../lib/api'
import type { Place } from '../../lib/location'
import { toWall, wallTime } from '../../lib/placeTime'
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

const DAY_MIN = 1440

/** Minutes past local midnight, or null if it doesn't happen today. */
function minutesOf(rows: USNOPhenomenon[] | undefined, phen: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(rows?.find((r) => r.phen === phen)?.time ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

const clock = (min: number | null) => (min == null ? 'none today' : wallTime(min * 60_000))
const percent = (min: number) => `${(min / DAY_MIN) * 100}%`

function DayBar({
  rise,
  set,
  dawn,
  dusk,
  now,
}: {
  rise: number
  set: number
  dawn: number | null
  dusk: number | null
  now: number
}) {
  const span = (from: number, to: number, color: string) => (
    <span
      className="absolute inset-y-0"
      style={{ left: percent(from), width: percent(to - from), backgroundColor: color }}
    />
  )
  const daylight = set - rise
  return (
    <div>
      <div aria-hidden="true" className="relative">
        <div className="relative h-5 overflow-hidden rounded bg-slate-950">
          {dawn != null && dusk != null && span(dawn, dusk, '#334e7c')}
          {span(rise, set, '#e9b949')}
        </div>
        <span
          className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-white ring-2 ring-slate-900"
          style={{ left: percent(now) }}
        />
      </div>
      <dl className="mt-2 flex justify-between gap-2">
        <div>
          <dt className="text-xs text-slate-400">Sunrise</dt>
          <dd className="font-medium">{clock(rise)}</dd>
        </div>
        <div className="text-center">
          <dt className="text-xs text-slate-400">Daylight</dt>
          <dd className="font-medium">
            {Math.floor(daylight / 60)} h {Math.round(daylight % 60)} min
          </dd>
        </div>
        <div className="text-right">
          <dt className="text-xs text-slate-400">Sunset</dt>
          <dd className="font-medium">{clock(set)}</dd>
        </div>
      </dl>
    </div>
  )
}

export default function SunMoonWidget({ place }: { place: Place }) {
  const { offsetMin, isPending } = usePlaceOffset(place)
  const { data, isLoading, error } = useQuery({
    queryKey: ['astro', place.lat, place.lon, offsetMin],
    queryFn: () => astroOneDay(place.lat, place.lon, offsetMin / 60),
    enabled: !isPending,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  })

  const minuteOfDay = (d: Date | null) =>
    d && (((toWall(d.getTime(), offsetMin) / 60_000) % DAY_MIN) + DAY_MIN) % DAY_MIN
  const now = minuteOfDay(new Date())!

  const astro = data?.data.properties?.data
  const fallback = error ? sunTimes(new Date(), place.lat, place.lon) : null
  const rise = fallback ? minuteOfDay(fallback.sunriseUtc) : minutesOf(astro?.sundata, 'Rise')
  const set = fallback ? minuteOfDay(fallback.sunsetUtc) : minutesOf(astro?.sundata, 'Set')
  const dawn = minutesOf(astro?.sundata, 'Begin Civil Twilight')
  const dusk = minutesOf(astro?.sundata, 'End Civil Twilight')

  return (
    <WidgetFrame title="Sun & moon" meta={data?.meta} isLoading={isPending || isLoading}>
      {rise != null && set != null && set > rise ? (
        <DayBar rise={rise} set={set} dawn={dawn} dusk={dusk} now={now} />
      ) : (
        <p>
          Sunrise {clock(rise)}, sunset {clock(set)}
        </p>
      )}
      {astro && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-slate-800 pt-2">
          {dawn != null && dusk != null && (
            <>
              <dt className="text-slate-400">Civil twilight</dt>
              <dd>
                {clock(dawn)} to {clock(dusk)}
              </dd>
            </>
          )}
          <dt className="text-slate-400">Moon</dt>
          <dd>
            <span aria-hidden="true">{PHASE_ICONS[astro.curphase ?? '']} </span>
            {astro.curphase ?? 'Phase unknown'}
            {astro.fracillum ? `, ${astro.fracillum} lit` : ''}
          </dd>
          <dt className="text-slate-400">Moonrise</dt>
          <dd>{clock(minutesOf(astro.moondata, 'Rise'))}</dd>
          <dt className="text-slate-400">Moonset</dt>
          <dd>{clock(minutesOf(astro.moondata, 'Set'))}</dd>
        </dl>
      )}
      {fallback && (
        <p className="mt-2 text-xs text-amber-300">
          The Naval Observatory is unavailable. Sun times are calculated here; moon data is missing.
        </p>
      )}
    </WidgetFrame>
  )
}
