/** App chrome: header with location search + navigation, routed content below. */

import { NavLink, Outlet } from 'react-router-dom'
import LocationSearch from './components/LocationSearch'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded px-2 py-1 text-sm ${isActive ? 'bg-slate-700 text-white' : 'text-slate-300 hover:text-white'}`

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-800 px-4 py-2">
        <h1 className="text-base font-semibold whitespace-nowrap">
          <NavLink to="/">🌦 Enviro Dashboard</NavLink>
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
      <div className="flex-1">
        <Outlet />
      </div>
    </div>
  )
}
