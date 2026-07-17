/** UV index widget. Data: EPA Envirofacts UV daily (US, by ZIP);
 * Open-Meteo uv_index_max fallback elsewhere. Category is always shown as
 * text alongside the color chip (WHO UV scale). */

import { useQuery } from '@tanstack/react-query'
import { uvDaily } from '../../lib/api'
import { useLocationState } from '../../context/LocationContext'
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

export default function UVWidget() {
  const { selected } = useLocationState()
  const { data, isLoading, error } = useQuery({
    queryKey: ['uv', selected.lat, selected.lon],
    queryFn: () => uvDaily(selected.lat, selected.lon),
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
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-slate-900"
            style={{ backgroundColor: category.color }}
          >
            {Math.round(index)}
          </span>
          <div>
            <p className="font-medium">{category.label}</p>
            <p className="text-xs text-slate-400">{category.advice}</p>
          </div>
        </div>
      ) : (
        <p className="text-slate-500">No UV forecast available.</p>
      )}
    </WidgetFrame>
  )
}
