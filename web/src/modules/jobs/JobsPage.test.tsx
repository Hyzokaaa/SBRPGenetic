import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi } from '../../test/api'
import { META, renderPage } from '../../test/render'
import { JobsPage } from './JobsPage'

const base = { created_at: '2026-11-14T10:00:00', started_at: '2026-11-14T10:00:00', finished_at: '2026-11-14T10:05:00', error: null }
const JOBS = [
  { ...base, id: 'b', type: 'batch', status: 'running', finished_at: null, launch_id: '20261114_100000', result: null,
    params: { configs: ['config18', 'config19'], instance_count: 120, seeds: 10 }, progress: { done: 30, total: 2400, remaining: 3600 } },
  { ...base, id: 'r', type: 'report', status: 'done', launch_id: '20261113_202621', progress: {},
    params: { launch: '20261113_202621' }, result: { files: ['report.html', 'report.pdf'] } },
  { ...base, id: 's', type: 'solve', status: 'done', launch_id: '20261114_123940', progress: {},
    params: { instance: 'inst102-5s80-400-c50-w20', config: 'config19', seed: 1 }, result: { fitness: 380.69, gap: 0.0232 } },
]

describe('JobsPage', () => {
  it('describe cada tipo de trabajo con su progreso o su resultado', async () => {
    mockApi({ 'GET /api/meta': META, 'GET /api/jobs': JOBS })
    renderPage(<JobsPage />, '/trabajos')
    expect(await screen.findByText('Comparar config18, config19')).toBeInTheDocument()
    expect(screen.getByText('30/2400 corridas · quedan ~1 h')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Detener' })).toBeInTheDocument()
    expect(screen.getByText('2 archivos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver el informe' })).toHaveAttribute('href', '/lanzamientos/20261113_202621?tab=informe')
    expect(screen.getByText('Resolver inst102')).toBeInTheDocument()
    expect(screen.getByText('380.69 (+2.32 %)')).toBeInTheDocument()
  })

  it('solo cuenta los repartos cuando se ejecutan uno tras otro', async () => {
    const solve = (id: string, config: string, progress: object) => ({ ...base, id, type: 'solve', status: 'running', finished_at: null,
      launch_id: null, result: null, params: { instance: 'inst54-7s20-100-c50-w20', config, seed: 1 }, progress })
    mockApi({ 'GET /api/meta': META, 'GET /api/jobs': [
      solve('p', 'config22', { phase: 1, phases_total: 4, generation: 3, max_iter: 25 }),
      solve('h', 'config23', { phase: 0, phases_total: 1, generation: 7, max_iter: 50 })] })
    renderPage(<JobsPage />, '/trabajos')
    expect(await screen.findByText('reparto 2/4 · gen. 3/25')).toBeInTheDocument()
    expect(screen.getByText('gen. 7/50')).toBeInTheDocument()
  })
})
