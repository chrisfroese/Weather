/** Selected-location state shared by the map, search, and (later) widgets. */

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { DEFAULT_PLACE, loadRecents, pushRecent, type Place } from '../lib/location'

interface LocationState {
  selected: Place
  recents: Place[]
  select: (place: Place) => void
}

const LocationContext = createContext<LocationState | null>(null)

export function LocationProvider({ children }: { children: ReactNode }) {
  const [recents, setRecents] = useState<Place[]>(() => loadRecents())
  const [selected, setSelected] = useState<Place>(() => loadRecents()[0] ?? DEFAULT_PLACE)

  const select = useCallback((place: Place) => {
    setSelected(place)
    setRecents(pushRecent(place))
  }, [])

  const value = useMemo(() => ({ selected, recents, select }), [selected, recents, select])
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocationState(): LocationState {
  const state = useContext(LocationContext)
  if (!state) throw new Error('useLocationState must be used within LocationProvider')
  return state
}
