/** Lets the dashboard put a panel's move/pin/remove controls inside the
 * header that each widget renders through WidgetFrame. */

import { createContext } from 'react'
import type { ReactNode } from 'react'

export interface PanelControls {
  grip: ReactNode
  actions: ReactNode
  /** Set when the panel is pinned somewhere other than the map's location. */
  pinnedTo: string | null
}

export const PanelControlsContext = createContext<PanelControls | null>(null)
