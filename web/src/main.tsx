import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import './index.css'
import { AppShell } from './modules/app/AppShell'
import { NAVIGATION } from './modules/app/navigation'
import { PendingPage } from './modules/app/PendingPage'
import { OverviewPage } from './modules/overview/OverviewPage'

const pending = NAVIGATION.flatMap((group) => group.items).filter((item) => item.phase)

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <OverviewPage /> },
      ...pending.map((item) => ({ path: `${item.to}/*`, element: <PendingPage item={item} /> })),
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
