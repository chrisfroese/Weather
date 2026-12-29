/** App chrome: header with location search + navigation, routed content below. */

import { NavLink, Outlet } from 'react-router-dom'
import LocationSearch from './components/LocationSearch'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded px-2 py-1 text-sm ${isActive ? 'bg-slate-700 text-white' : 'text-slate-300 hover:text-white'}`

export default function Layout() {
  return (
    <div className="flex h-dvh flex-col bg-slate-950 text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-sky-600 focus:px-3 focus:py-1.5 focus:text-white"
      >
        Skip to content
      </a>
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-800 px-4 py-2">
        <h1 className="text-base font-semibold whitespace-nowrap">
          <NavLink to="/">Enviro Dashboard</NavLink>
        </h1>
        <div className="min-w-0 flex-1">
          <LocationSearch />
        </div>
        <nav aria-label="Main navigation" className="flex gap-1">
          <NavLink to="/" end className={navLinkClass}>
            Map
          </NavLink>
          <NavLink to="/history" className={navLinkClass}>
            History
          </NavLink>
          <NavLink to="/sources" className={navLinkClass}>
            Sources
          </NavLink>
          <NavLink to="/admin" className={navLinkClass}>
            Admin
          </NavLink>
        </nav>
      </header>
      <div id="main-content" className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>
    </div>
  )
}
