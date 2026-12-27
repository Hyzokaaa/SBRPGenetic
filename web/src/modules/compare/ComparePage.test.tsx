import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { lastBody, mockApi } from '../../test/api'
import { META, renderPage } from '../../test/render'
import { ComparePage } from './ComparePage'

const config = (number: number, gap: number | null) => ({
  name: `config${number}`, number, recommended: number === 19, algorithm: 'GA', population: 200, max_iter: 25,
  description: { assignment: 'Portafolio de 4 repartos', search: 'GA · cruce BCRC', improvement: null, budget: '', portfolio: [] },
  result: gap == null ? null : { gap_mean: gap, time_mean: 6 },
})
const instance = (number: number, w: number, stops: number) => ({ name: `inst${number}-x-s${stops}-w${w}`, number, w, stops, students: 25 })
const jobs: unknown[] = []

function routes() {
  return {
    'GET /api/meta': META,
    'GET /api/jobs': () => jobs,
    'GET /api/configs': [config(18, 0.0207), config(19, 0.0182), config(3, null)],
    'GET /api/instances': { config: 'config19', launch: null, instances: [instance(1, 5, 5), instance(2, 40, 5), instance(3, 40, 10)] },
    'POST /api/jobs/estimate': (body: { configs: string[]; instances: string[] | null; seeds: number }) => ({
      runs: body.configs.length * (body.instances?.length ?? 3) * body.seeds, instances: body.instances?.length ?? 3,
      per_config: body.configs.map((name) => ({ config: name, launch: name === 'config3' ? null : 'x', seconds: name === 'config3' ? null : 600 })),
      workers: 4, cpu_count: 8, seconds: body.configs.includes('config3') ? null : 300,
      seconds_known: body.configs.some((name) => name !== 'config3') ? 300 : null }),
    'POST /api/jobs': (body: Record<string, unknown>) => {
      const job = { id: 'job1', type: 'batch', status: 'running', params: { ...body, instance_count: 2 }, progress: { done: 3, total: 40, remaining: 120 },
        created_at: '2026-11-14T10:00:00', started_at: '2026-11-14T10:00:00', finished_at: null, launch_id: null, error: null, result: null }
      jobs.push(job)
      return job
    },
  }
}

describe('ComparePage', () => {
  it('estima el presupuesto y lanza la comparación con las configuraciones e instancias elegidas', async () => {
    const api = mockApi(routes())
    renderPage(<ComparePage />, '/comparar?configs=config18,config19', '/comparar')
    expect(await screen.findByText('config18')).toBeInTheDocument()

    // Filtrar a las instancias con w = 40: dos de las tres
    await userEvent.click(screen.getByRole('radio', { name: 'Filtrar' }))
    await userEvent.click(within(screen.getByRole('group', { name: 'Distancia a pie (w)' })).getByRole('button', { name: '40' }))
    expect(screen.getByText('2 instancias elegidas.')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Semillas por instancia'))
    await userEvent.type(screen.getByLabelText('Semillas por instancia'), '10')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Lanzar 40 corridas' })).toBeEnabled())
    expect(screen.getByText('5 min')).toBeInTheDocument()
    expect(screen.getByLabelText(/Procesos en paralelo/)).toHaveValue(4)   // la mitad de 8 núcleos

    await userEvent.click(screen.getByRole('button', { name: 'Lanzar 40 corridas' }))
    expect(lastBody(api, '/api/jobs')).toEqual({ type: 'batch', configs: ['config18', 'config19'],
      instances: ['inst2-x-s5-w40', 'inst3-x-s10-w40'], seeds: 10, workers: 4 })
    expect(await screen.findByText('Comparación en curso')).toBeInTheDocument()
    expect(screen.getByText(/3 de 40 corridas/)).toBeInTheDocument()
  })

  it('lanza una rejilla con los niveles elegidos de cada factor', async () => {
    const api = mockApi({
      ...routes(),
      'GET /api/operators': { defaults: {}, families: {
        crossover: [{ name: 'BCRC_CROSSOVER_OPERATOR_SBRP', label: 'BCRC' }, { name: 'EAX_CROSSOVER_OPERATOR_SBRP', label: 'EAX' }],
        mutation: [{ name: 'RELOCATE_MUTATION_OPERATOR_SBRP', label: 'Reubicar parada' }] } },
      'GET /api/configs/config19': { ...config(19, 0.0182), json: { crossover_operator: 'BCRC_CROSSOVER_OPERATOR_SBRP', tournament_size: 15,
        number_of_selected_solutions: 2 },
        base: 'config19', differences: [], results: [] },
    })
    renderPage(<ComparePage />, '/comparar?modo=rejilla', '/comparar')
    const crossover = await screen.findByRole('group', { name: 'Cruce' })
    await userEvent.click(await within(crossover).findByRole('button', { name: 'BCRC' }))
    await userEvent.click(within(crossover).getByRole('button', { name: 'EAX' }))
    expect(screen.getByText('2 combinaciones × 3 instancias × 2 semillas')).toBeInTheDocument()
    expect(screen.getByText(/la población debe ser de al menos 16/)).toBeInTheDocument()
    expect(screen.getAllByText('fijo: el de por defecto').length).toBeGreaterThan(0)       // mutación: config19 no la define aquí
    await userEvent.click(screen.getByRole('button', { name: 'Lanzar la rejilla (12 corridas)' }))
    expect(lastBody(api, '/api/jobs')).toMatchObject({ type: 'grid', base: 'config19', seeds: 2, population: 100, max_iter: 50,
      factors: { crossover_operator: ['BCRC_CROSSOVER_OPERATOR_SBRP', 'EAX_CROSSOVER_OPERATOR_SBRP'] }, instances: null })
  })

  it('avisa de que no puede estimar las configuraciones sin evaluar', async () => {
    mockApi(routes())
    renderPage(<ComparePage />, '/comparar?configs=config3', '/comparar')
    expect(await screen.findByText('ninguna configuración elegida se ha evaluado')).toBeInTheDocument()
  })
})
