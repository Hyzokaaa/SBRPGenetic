import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { GEOMETRY, lastBody, mockApi } from '../../test/api'
import { LabPage } from './LabPage'

const solution = (value: number, routes: number[][], feasible = true) =>
  ({ value, routes, feasible, violations: feasible ? [] : ['Paradas sin visitar: 4'] })
const child = (value: number, kind: 'A' | 'B') => ({
  ...solution(value, [[1, 2], [3, 4]]), edges: [[0, 1, 'AB'], [1, 2, kind], [0, 2, 'AB'], [0, 3, 'nueva']],
  counts: { A: kind === 'A' ? 1 : 0, B: kind === 'B' ? 1 : 0, AB: 2, nueva: 1 }, change: -0.05, better_than_both: kind === 'A',
  inheritance: 0.25,
})
const ROUTES = {
  'GET /api/operators': {
    families: {
      assignment: [{ name: 'H_STUDENT_TO_CLOSEST_STOP_STRATEGY', label: 'Parada más cercana al estudiante' }],
      route_generator: [{ name: 'RANDOM_ROUTE_GENERATION_STRATEGY', label: 'Aleatoria' }],
      crossover: [{ name: 'EAX_CROSSOVER_OPERATOR_SBRP', label: 'EAX' }, { name: 'BCRC_CROSSOVER_OPERATOR_SBRP', label: 'BCRC' }],
      mutation: [{ name: 'COMPOSITE_MUTATION_OPERATOR_SBRP', label: 'Compuesta' }],
    },
    defaults: { assignment: 'H_STUDENT_TO_CLOSEST_STOP_STRATEGY', route_generator: 'RANDOM_ROUTE_GENERATION_STRATEGY',
      crossover: 'EAX_CROSSOVER_OPERATOR_SBRP', mutation: 'COMPOSITE_MUTATION_OPERATOR_SBRP' },
  },
  'GET /api/instances': { config: 'config19', launch: null, instances: [{ ...GEOMETRY, stops: 4, students: 2 }] },
  [`GET /api/instances/${GEOMETRY.name}`]: GEOMETRY,
  'POST /api/lab/population': { loads: { 1: 1, 2: 1 }, individuals: [
    { index: 0, ...solution(48.28, [[1, 2], [3, 4]]) }, { index: 1, ...solution(52.36, [[1], [2, 3, 4]]) }] },
  'POST /api/lab/crossover': { operator: 'BCRC_CROSSOVER_OPERATOR_SBRP', parents: [solution(48.28, [[1]]), solution(52.36, [[1]])],
    raw: [{ ...child(47, 'A'), feasible: false, violations: ['Paradas sin visitar: 4'] }, child(50, 'B')],
    repaired: [child(46.5, 'A'), child(49.9, 'B')] },
  'POST /api/lab/mutation': { operator: 'COMPOSITE_MUTATION_OPERATOR_SBRP', parent: solution(48.28, [[1, 2], [3, 4]]),
    result: solution(45.1, [[2, 1], [3, 4]]), edges: [[0, 2, 'nueva'], [1, 2, 'AB']], new: 1, removed: 1,
    steps: [{ step: 1, value: 46, feasible: true }, { step: 2, value: 45.1, feasible: true }] },
}

const renderLab = (query = `?instancia=${GEOMETRY.name}&tam=2&semilla=7`) => render(
  <MemoryRouter initialEntries={[`/operadores${query}`]}><LabPage /></MemoryRouter>)

describe('LabPage', () => {
  it('pide generar una población si no hay ninguna en la URL', async () => {
    mockApi(ROUTES)
    renderLab('')
    expect(await screen.findByText('Genera una población para empezar')).toBeInTheDocument()
  })

  it('cruza los padres elegidos y explica a los hijos antes y después de reparar', async () => {
    const api = mockApi(ROUTES)
    renderLab()
    expect(await screen.findByText(/Padre A · #0 · 48.28/)).toBeInTheDocument()
    expect(lastBody(api, '/api/lab/population')).toMatchObject({ instance: GEOMETRY.name, size: 2, seed: 7 })

    await userEvent.selectOptions(screen.getByLabelText('Operador de cruce'), 'BCRC_CROSSOVER_OPERATOR_SBRP')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar cruce' }))
    expect(lastBody(api, '/api/lab/crossover')).toMatchObject({ a: 0, b: 1, operator: 'BCRC_CROSSOVER_OPERATOR_SBRP' })
    expect(await screen.findByText(/Hijo 1 \(parte de A\) · 46.50/)).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /Aristas del hijo/ })).toHaveLength(2)
    const table = screen.getByRole('table')
    expect(within(table).getAllByText('1 / 0 / 2 / 1')).toHaveLength(1)
    expect(within(table).getAllByText('✓ Factible')).toHaveLength(2)

    // Antes de reparar se ve lo que rompe el cruce
    await userEvent.click(screen.getByRole('radio', { name: 'Antes de reparar' }))
    expect(screen.getAllByText(/1 restricción rota/)).toHaveLength(2)        // en la tarjeta del hijo y en la tabla
    expect(screen.getByText(/Antes de reparar se ve lo que el cruce rompe por sí solo: Paradas sin visitar: 4/)).toBeInTheDocument()
  })

  it('muta el padre A y muestra las aristas nuevas y cada aplicación', async () => {
    const api = mockApi(ROUTES)
    renderLab()
    await screen.findByText(/Padre A · #0/)
    await userEvent.click(screen.getByRole('tab', { name: 'Mutación' }))
    await userEvent.clear(screen.getByLabelText('Aplicaciones'))
    await userEvent.type(screen.getByLabelText('Aplicaciones'), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Mutar el padre A' }))
    expect(lastBody(api, '/api/lab/mutation')).toMatchObject({ a: 0, times: 2, operator: 'COMPOSITE_MUTATION_OPERATOR_SBRP' })
    expect(await screen.findAllByText('45.10')).toHaveLength(2)                 // tarjeta y última aplicación
    expect(screen.getByText(/−6.59 % frente al padre A/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /padre A mutado/ })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(3)
  })
})
