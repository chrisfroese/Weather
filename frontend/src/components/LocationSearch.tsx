/** Location search box: Nominatim geocoding via the backend proxy,
 * browser geolocation ("use my location"), and recent locations. */

import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { geocodeReverse, geocodeSearch } from '../lib/api'
import { formatCoords } from '../lib/coords'
import type { Place } from '../lib/location'
import { useLocationState } from '../context/LocationContext'

// The backend hard-limits Nominatim to 1 request/s (its usage policy) and
// answers 429 beyond that, so searches must be spaced more than 1s apart.
const SEARCH_DEBOUNCE_MS = 1100

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

export default function LocationSearch() {
  const { selected, recents, select } = useLocationState()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const debouncedQuery = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const { data: results, isFetching } = useQuery({
    queryKey: ['geocode', debouncedQuery],
    queryFn: () => geocodeSearch(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
    staleTime: 5 * 60 * 1000,
  })

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  function choose(place: Place) {
    select(place)
    setQuery('')
    setOpen(false)
    setGeoError(null)
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by this browser; search instead.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        let name = formatCoords(coords.latitude, coords.longitude, 2)
        try {
          const reverse = await geocodeReverse(coords.latitude, coords.longitude)
          if (reverse.data?.display_name) name = shortName(reverse.data.display_name)
        } catch {
          // reverse geocode is cosmetic; coordinates label is fine
        }
        setLocating(false)
        choose({ name, lat: coords.latitude, lon: coords.longitude })
      },
      (error) => {
        setLocating(false)
        setGeoError(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission denied; search for a place instead.'
            : 'Could not determine your location; search for a place instead.',
        )
      },
      { timeout: 10_000 },
    )
  }

  return (
    <div ref={rootRef} className="relative w-full max-w-md">
      <div className="flex items-center gap-2">
        <label htmlFor="location-search" className="sr-only">
          Search for a location
        </label>
        <input
          id="location-search"
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder={`Search location… (current: ${selected.name})`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          className="w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          aria-label="Use my location"
          title="Use my location"
          className="rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-sm text-slate-100 hover:bg-slate-700 disabled:opacity-50"
        >
          {locating ? '…' : '📍'}
        </button>
      </div>

      {geoError && (
        <p role="alert" className="mt-1 text-xs text-amber-400">
          {geoError}
        </p>
      )}

      {open && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-slate-600 bg-slate-800 shadow-lg">
        <ul id={listId} role="listbox" aria-label="Location results">
          {debouncedQuery.length >= 2 &&
            (results?.data ?? []).map((r) => (
              <li key={`${r.lat},${r.lon}`} role="option" aria-selected="false">
                <button
                  type="button"
                  onClick={() =>
                    choose({
                      name: shortName(r.display_name),
                      lat: Number(r.lat),
                      lon: Number(r.lon),
                    })
                  }
                  className="block w-full px-3 py-2 text-left text-sm text-slate-100 hover:bg-slate-700"
                >
                  {r.display_name}
                </button>
              </li>
            ))}
          {debouncedQuery.length >= 2 && !isFetching && results?.data.length === 0 && (
            <li className="px-3 py-2 text-sm text-slate-400">No results</li>
          )}
          {debouncedQuery.length < 2 && recents.length > 0 && (
            <>
              <li className="px-3 pt-2 text-xs uppercase tracking-wide text-slate-400">Recent</li>
              {recents.map((place) => (
                <li key={`${place.lat},${place.lon}`} role="option" aria-selected="false">
                  <button
                    type="button"
                    onClick={() => choose(place)}
                    className="block w-full px-3 py-2 text-left text-sm text-slate-100 hover:bg-slate-700"
                  >
                    {place.name}
                  </button>
                </li>
              ))}
            </>
          )}
        </ul>
          <p className="border-t border-slate-700 px-3 py-1.5 text-[11px] text-slate-400">
            Geocoding ©{' '}
            <a href="https://www.openstreetmap.org/copyright" className="underline">
              OpenStreetMap
            </a>{' '}
            contributors
          </p>
        </div>
      )}
    </div>
  )
}

/** First three comma-separated parts of a Nominatim display_name. */
function shortName(displayName: string): string {
  return displayName.split(',').slice(0, 3).join(',').trim()
}
