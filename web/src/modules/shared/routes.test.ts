import { describe, expect, it } from 'vitest'
import { GEOMETRY } from '../../test/api'
import { routeRows } from './routes'
import type { InstanceGeometry } from './types'

describe('routeRows', () => {
  it('cuenta estudiantes y la longitud del circuito cerrado desde la escuela', () => {
    const [row] = routeRows(GEOMETRY as InstanceGeometry, [[1, 2, 3]], { 1: 5, 2: 3 })
    expect(row.students).toBe(8)
    expect(row.length).toBeCloseTo(10 + 10 + 10 + 10)
  })
  it('ignora paradas que no existen en la instancia', () => {
    const [row] = routeRows(GEOMETRY as InstanceGeometry, [[4, 99]], {})
    expect(row.length).toBeCloseTo(20)
  })
})
