/** Hourly forecast query, shared by every panel that needs it (one cache
 * entry), plus the place's UTC offset, which NWS includes in each stamp. */

import { useQuery } from '@tanstack/react-query'
import { weatherForecastHourly } from '../lib/api'
import type { Place } from '../lib/location'
import { offsetMinutes } from '../lib/placeTime'

export function useHourlyForecast(place: Place) {
  return useQuery({
    queryKey: ['weather-hourly', place.lat, place.lon],
    queryFn: () => weatherForecastHourly(place.lat, place.lon),
    refetchInterval: 30 * 60 * 1000,
  })
}

/** Minutes from UTC at the place; the browser's offset if NWS doesn't cover it. */
export function usePlaceOffset(place: Place): { offsetMin: number; isPending: boolean } {
  const { data, isPending } = useHourlyForecast(place)
  const fromNws = offsetMinutes(data?.data.properties?.periods?.[0]?.startTime)
  return { offsetMin: fromNws ?? -new Date().getTimezoneOffset(), isPending }
}
