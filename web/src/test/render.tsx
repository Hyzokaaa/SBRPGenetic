import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AppDataProvider } from '../modules/shared/AppData'

export const META = { recommended_config: 'config19', grid_base_config: 'config19', canonical_launch: '20261113_202621', operator_labels: {
  H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY: 'Parada más cercana a la escuela' }, read_only: false, commit: 'abc1234' }

/** Renderiza una página con los datos compartidos de la aplicación y el enrutador en la URL indicada. */
export function renderPage(element: ReactNode, url: string, path = url.split('?')[0]) {
  return render(
    <AppDataProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes><Route path={path} element={element} /></Routes>
      </MemoryRouter>
    </AppDataProvider>,
  )
}
