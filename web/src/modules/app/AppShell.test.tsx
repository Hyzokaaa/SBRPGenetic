import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { mockApi } from '../../test/api'
import { META } from '../../test/render'
import { AppDataProvider } from '../shared/AppData'
import { AppShell } from './AppShell'

function Where() {
  const location = useLocation()
  return <p>Página: {location.pathname}</p>
}

const ROUTES = {
  'GET /api/meta': META,
  'GET /api/jobs': [],
  'GET /api/instances': { config: 'config19', launch: null, instances: [
    { name: 'inst54-7s20-100-c50-w20', number: 54, stops: 20, students: 100, capacity: 50, w: 20 },
    { name: 'inst5-4s5-25-c25-w20', number: 5, stops: 5, students: 25, capacity: 25, w: 20 }] },
  'GET /api/configs': [{ name: 'config19', recommended: true, description: { assignment: 'Portafolio', search: 'GA' } }],
  'GET /api/launches': [{ id: '20261113_202621', type: 'batch', configs: ['config19'], config_count: 1 }],
}

const renderShell = () => render(
  <AppDataProvider>
    <MemoryRouter initialEntries={['/']}>
      <Routes><Route element={<AppShell />}><Route path="*" element={<Where />} /></Route></Routes>
    </MemoryRouter>
  </AppDataProvider>,
)

describe('AppShell', () => {
  it('abre la búsqueda con Ctrl+K y navega con el teclado', async () => {
    mockApi(ROUTES)
    renderShell()
    await userEvent.keyboard('{Control>}k{/Control}')
    const box = await screen.findByRole('combobox')
    expect(screen.getAllByRole('option').length).toBeGreaterThan(5)               // sin texto: las páginas
    await userEvent.type(box, 'metodologia')                                       // sin tilde también vale
    expect(screen.getByRole('option', { name: /Metodología/ })).toHaveAttribute('aria-selected', 'true')
    await userEvent.clear(box)
    await userEvent.type(box, 'inst5')
    expect(await screen.findByRole('option', { name: /inst54/ })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByText('Página: /instancias/inst5-4s5-25-c25-w20')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('en pantallas estrechas el menú se despliega y se cierra al navegar', async () => {
    mockApi(ROUTES)
    renderShell()
    await userEvent.click(screen.getByRole('button', { name: /Menú/ }))
    const menus = screen.getAllByRole('navigation', { name: 'Principal' })
    expect(menus).toHaveLength(2)                                                   // lateral (oculto con CSS) y desplegable
    await userEvent.click(screen.getAllByRole('link', { name: 'Comparar' })[1])
    expect(screen.getByText('Página: /comparar')).toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Principal' })).toHaveLength(1)
  })
})
