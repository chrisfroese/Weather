/** Hosts React content in a MapLibre popup, so popups can use the same
 * components and queries as the dashboard panels. */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import maplibregl from 'maplibre-gl'
import type { ReactNode } from 'react'

const EDGE = 8

/** Slide the map just enough to bring the whole popup into view. */
function panIntoView(map: maplibregl.Map, popup: maplibregl.Popup) {
  const box = popup.getElement()?.getBoundingClientRect()
  if (!box) return
  const view = map.getContainer().getBoundingClientRect()
  const shift = (start: number, end: number, viewStart: number, viewEnd: number) =>
    start < viewStart + EDGE
      ? start - viewStart - EDGE
      : end > viewEnd - EDGE
        ? Math.min(end - viewEnd + EDGE, start - viewStart - EDGE)
        : 0
  const x = shift(box.left, box.right, view.left, view.right)
  const y = shift(box.top, box.bottom, view.top, view.bottom)
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (x || y) map.panBy([x, y], { duration: still ? 0 : 250 })
}

interface Props {
  map: maplibregl.Map
  lngLat: [number, number]
  /** Gap between the point and the popup, px: the marker's radius plus air. */
  offset: number
  onClose: () => void
  children: ReactNode
}

export default function MapPopup({ map, lngLat, offset, onClose, children }: Props) {
  const [content] = useState(() => document.createElement('div'))
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  const [lng, lat] = lngLat
  useEffect(() => {
    const popup = new maplibregl.Popup({ offset, maxWidth: '300px', closeOnClick: false })
      .setLngLat([lng, lat])
      .setDOMContent(content)
      .addTo(map)
    const handleClose = () => onCloseRef.current()
    popup.on('close', handleClose)
    popup.getElement().addEventListener('keydown', (e) => {
      if (e.key === 'Escape') popup.remove()
    })
    // fires once on open, then again when loaded data makes the popup taller
    const observer = new ResizeObserver(() => {
      popup.setLngLat([lng, lat])
      panIntoView(map, popup)
    })
    observer.observe(content)
    return () => {
      observer.disconnect()
      popup.off('close', handleClose)
      popup.remove()
    }
  }, [map, lng, lat, offset, content])

  return createPortal(children, content)
}
