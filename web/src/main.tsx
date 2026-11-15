import { lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import './index.css'
import { AppShell } from './modules/app/AppShell'
import { RouteError } from './modules/app/RouteError'
import { AppDataProvider } from './modules/shared/AppData'
import { Skeleton } from './modules/shared/components/States'

// Cada página se carga por separado (las gráficas solo se descargan al abrir la página que las usa)
const OverviewPage = lazy(() => import('./modules/overview/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const SolvePage = lazy(() => import('./modules/solve/SolvePage').then((m) => ({ default: m.SolvePage })))
const JobsPage = lazy(() => import('./modules/jobs/JobsPage').then((m) => ({ default: m.JobsPage })))
const LaunchesPage = lazy(() => import('./modules/launches/LaunchesPage').then((m) => ({ default: m.LaunchesPage })))
const LaunchPage = lazy(() => import('./modules/launches/LaunchPage').then((m) => ({ default: m.LaunchPage })))
const RunPage = lazy(() => import('./modules/launches/RunPage').then((m) => ({ default: m.RunPage })))
const InstancesPage = lazy(() => import('./modules/instances/InstancesPage').then((m) => ({ default: m.InstancesPage })))
const InstancePage = lazy(() => import('./modules/instances/InstancePage').then((m) => ({ default: m.InstancePage })))
const ConfigsPage = lazy(() => import('./modules/configs/ConfigsPage').then((m) => ({ default: m.ConfigsPage })))
const ConfigPage = lazy(() => import('./modules/configs/ConfigPage').then((m) => ({ default: m.ConfigPage })))
const ComparePage = lazy(() => import('./modules/compare/ComparePage').then((m) => ({ default: m.ComparePage })))
const LabPage = lazy(() => import('./modules/lab/LabPage').then((m) => ({ default: m.LabPage })))
const MethodologyPage = lazy(() => import('./modules/methodology/MethodologyPage').then((m) => ({ default: m.MethodologyPage })))

const page = (element: ReactNode) => <Suspense fallback={<Skeleton className="h-96" />}>{element}</Suspense>

const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: page(<OverviewPage />) },
      { path: '/resolver', element: page(<SolvePage />) },
      { path: '/trabajos', element: page(<JobsPage />) },
      { path: '/lanzamientos', element: page(<LaunchesPage />) },
      { path: '/lanzamientos/:launch', element: page(<LaunchPage />) },
      { path: '/lanzamientos/:launch/corridas/:config/:instance/:run', element: page(<RunPage />) },
      { path: '/instancias', element: page(<InstancesPage />) },
      { path: '/instancias/:name', element: page(<InstancePage />) },
      { path: '/configuraciones', element: page(<ConfigsPage />) },
      { path: '/configuraciones/:name', element: page(<ConfigPage />) },
      { path: '/comparar', element: page(<ComparePage />) },
      { path: '/operadores', element: page(<LabPage />) },
      { path: '/metodologia', element: page(<MethodologyPage />) },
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
