import { lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import './index.css'
import { AppShell } from './modules/app/AppShell'
import { NAVIGATION } from './modules/app/navigation'
import { PendingPage } from './modules/app/PendingPage'
import { RouteError } from './modules/app/RouteError'
import { AppDataProvider } from './modules/shared/AppData'
import { Skeleton } from './modules/shared/components/States'

// Cada página se carga por separado (las gráficas solo se descargan al abrir la página que las usa)
const OverviewPage = lazy(() => import('./modules/overview/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const SolvePage = lazy(() => import('./modules/solve/SolvePage').then((m) => ({ default: m.SolvePage })))
const JobsPage = lazy(() => import('./modules/jobs/JobsPage').then((m) => ({ default: m.JobsPage })))

const page = (element: ReactNode) => <Suspense fallback={<Skeleton className="h-96" />}>{element}</Suspense>
const pending = NAVIGATION.flatMap((group) => group.items).filter((item) => item.phase)

const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: page(<OverviewPage />) },
      { path: '/resolver', element: page(<SolvePage />) },
      { path: '/trabajos', element: page(<JobsPage />) },
      ...pending.map((item) => ({ path: `${item.to}/*`, element: <PendingPage item={item} /> })),
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppDataProvider>
      <RouterProvider router={router} />
    </AppDataProvider>
  </StrictMode>,
)
