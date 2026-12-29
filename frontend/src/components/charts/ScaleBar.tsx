/** Banded scale with a marker, for indexes with official categories (UV, AQI).
 * Bands are equal width because the categories, not the raw units, are what
 * people act on. Decorative: callers print the value and category. */

export interface ScaleBand {
  /** Inclusive upper bound. */
  upTo: number
  color: string
}

export default function ScaleBar({ value, bands }: { value: number; bands: ScaleBand[] }) {
  const found = bands.findIndex((b) => value <= b.upTo)
  const index = found === -1 ? bands.length - 1 : found
  const floor = index === 0 ? 0 : bands[index - 1].upTo
  const within = Math.min(1, Math.max(0, (value - floor) / (bands[index].upTo - floor)))
  const position = ((index + within) / bands.length) * 100

  return (
    <div aria-hidden="true" className="relative mt-2 flex h-2 gap-0.5">
      {bands.map((band, i) => (
        <span
          key={band.upTo}
          className="flex-1 first:rounded-l-full last:rounded-r-full"
          style={{ backgroundColor: band.color, opacity: i === index ? 1 : 0.3 }}
        />
      ))}
      <span
        className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-white ring-2 ring-slate-900"
        style={{ left: `clamp(2px, ${position}%, 100% - 2px)` }}
      />
    </div>
  )
}
