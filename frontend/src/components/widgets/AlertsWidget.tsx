/** Active alerts widget for the selected point. Data: NWS /alerts/active. */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { alertsActive } from '../../lib/api'
import type { Place } from '../../lib/location'
import { severityColor } from '../../lib/alertColors'
import { stampDayTime } from '../../lib/placeTime'
import WidgetFrame from './WidgetFrame'

export default function AlertsWidget({ place }: { place: Place }) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const { data, isLoading, error } = useQuery({
    queryKey: ['alerts-active', place.lat, place.lon],
    queryFn: () => alertsActive(place.lat, place.lon),
    refetchInterval: 5 * 60 * 1000,
  })

  const features = data?.data.features ?? []

  return (
    <WidgetFrame
      title="Active alerts"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {features.length === 0 && <p className="text-slate-400">No active alerts for this location.</p>}
      <ul className="space-y-2">
        {features.map((f, index) => {
          const p = f.properties
          const id = f.id ?? p['@id'] ?? String(index)
          const isOpen = expanded === id
          return (
            <li key={id} className="rounded border border-slate-700">
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : id)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left"
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: severityColor(p.severity) }}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{p.event}</span>{' '}
                  <span className="text-xs text-slate-400">({p.severity ?? 'Unknown'})</span>
                  <span className="block text-xs text-slate-300">
                    Until {stampDayTime(p.ends ?? p.expires)}
                  </span>
                </span>
              </button>
              {isOpen && (
                <div className="space-y-1 border-t border-slate-700 px-2 py-2 text-xs text-slate-300">
                  <p className="font-medium">{p.headline}</p>
                  <p className="text-slate-400">{p.areaDesc}</p>
                  <p className="whitespace-pre-line">{p.description}</p>
                  {p.instruction && (
                    <p className="whitespace-pre-line font-medium">{p.instruction}</p>
                  )}
                  {p['@id'] && (
                    <a href={p['@id']} className="text-sky-400 underline" rel="noreferrer">
                      View at weather.gov ({p.senderName})
                    </a>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </WidgetFrame>
  )
}
