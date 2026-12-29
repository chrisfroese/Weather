/** UV index widget. Data: EPA Envirofacts UV daily (US, by ZIP);
 * Open-Meteo uv_index_max fallback elsewhere. Category is always shown as
 * text alongside the color chip (WHO UV scale). */

import { useQuery } from '@tanstack/react-query'
import { uvDaily } from '../../lib/api'
import type { Place } from '../../lib/location'
import ScaleBar from '../charts/ScaleBar'
import WidgetFrame from './WidgetFrame'

interface UVCategory {
  label: string
  color: string
  advice: string
}

export function uvCategory(index: number): UVCategory {
  if (index <= 2) return { label: 'Low', color: '#4ade80', advice: 'Minimal protection needed.' }
  if (index <= 5)
    return { label: 'Moderate', color: '#facc15', advice: 'Seek shade near midday.' }
  if (index <= 7)
    return { label: 'High', color: '#fb923c', advice: 'Cover up; SPF 30+ recommended.' }
  if (index <= 10)
    return { label: 'Very high', color: '#f87171', advice: 'Minimize midday sun exposure.' }
  return { label: 'Extreme', color: '#c084fc', advice: 'Avoid sun exposure where possible.' }
}

const UV_BANDS = [2, 5, 7, 10, 13].map((upTo) => ({ upTo, color: uvCategory(upTo).color }))

export default function UVWidget({ place }: { place: Place }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['uv', place.lat, place.lon],
    queryFn: () => uvDaily(place.lat, place.lon),
    staleTime: 60 * 60 * 1000,
  })

  let index: number | null = null
  if (data) {
    index = Array.isArray(data.data)
      ? (data.data[0]?.UV_INDEX ?? null)
      : (data.data.daily?.uv_index_max?.[0] ?? null)
  }
  const category = index != null ? uvCategory(index) : null

  return (
    <WidgetFrame
      title="UV index"
      meta={data?.meta}
      isLoading={isLoading}
      error={error as Error | null}
    >
      {index != null && category ? (
        <div>
          <p className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold leading-none text-slate-50">
              {Math.round(index)}
            </span>
            <span className="font-medium">{category.label}</span>
          </p>
          <ScaleBar value={index} bands={UV_BANDS} />
          <p className="mt-2 text-xs text-slate-400">{category.advice}</p>
        </div>
      ) : (
        <p className="text-slate-400">No UV forecast available.</p>
      )}
    </WidgetFrame>
  )
}
