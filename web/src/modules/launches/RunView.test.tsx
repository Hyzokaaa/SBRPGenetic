import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GEOMETRY, mockApi } from '../../test/api'
import { META, renderPage } from '../../test/render'
import type { RunDetail } from '../shared/types'
import { RunView } from './RunView'

const RUN: RunDetail = {
  launch: '20261113_202621', config: 'config19', instance: GEOMETRY.name, run: 3, seed: 531, value: 40, iteration: 4,
  execution_time: 2.31, stop_reason: 'max_iter', stop_iteration: 25, feasible: true, violations: null,
  assignment: 'H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY', assignment_changes: 2, routes: [[1, 2], [3, 4]],
  loads: { 1: 1, 2: 1 }, has_config: true, revalidation: { available: true, value: 40, violations: [] },
}
const api = () => mockApi({ 'GET /api/meta': META, 'GET /api/jobs': [], [`GET /api/instances/${GEOMETRY.name}`]: GEOMETRY })

describe('RunView', () => {
  it('muestra la revalidación, el gap y la acción de repetir con la misma semilla', async () => {
    api()
    renderPage(<RunView run={RUN} type="batch" />, '/corrida')
    expect(await screen.findByText(/Factible con el validador actual y la distancia recalculada coincide/)).toBeInTheDocument()
    expect(screen.getByText('iguala el mejor conocido')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Repetir con la misma semilla' }))
      .toHaveAttribute('href', `/resolver?instancia=${GEOMETRY.name}&config=config19&semilla=531`)
    expect(await screen.findAllByRole('row')).toHaveLength(3)                  // cabecera + 2 rutas
  })

  it('señala las violaciones y oculta los enlaces a la configuración en las rejillas', async () => {
    api()
    renderPage(<RunView run={{ ...RUN, revalidation: { available: true, value: 41, violations: ['Ruta 2 excede la capacidad'] } }}
      type="grid" />, '/corrida')
    expect(await screen.findByText('Ruta 2 excede la capacidad')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Repetir/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver config19' })).not.toBeInTheDocument()
  })
})
