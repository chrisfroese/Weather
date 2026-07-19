import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import 'maplibre-gl/dist/maplibre-gl.css'
import './index.css'
import Layout from './Layout'
import Home from './pages/Home'
import Sources from './pages/Sources'
import { LocationProvider } from './context/LocationContext'

// history (Recharts) and admin load on demand to keep the main bundle lean
const History = lazy(() => import('./pages/History'))
const Admin = lazy(() => import('./pages/Admin'))

const lazyPage = (element: React.ReactNode) => (
  <Suspense fallback={<p className="p-6 text-sm text-slate-500">Loading…</p>}>{element}</Suspense>
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
})

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'history', element: lazyPage(<History />) },
      { path: 'sources', element: <Sources /> },
      { path: 'admin', element: lazyPage(<Admin />) },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LocationProvider>
        <RouterProvider router={router} />
      </LocationProvider>
    </QueryClientProvider>
  </StrictMode>,
)
