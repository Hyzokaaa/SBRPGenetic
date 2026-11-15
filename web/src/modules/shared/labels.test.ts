import { describe, expect, it } from 'vitest'
import { operatorLabel } from './labels'

const LABELS = { H_STUDENT_TO_FEWEST_STOPS_STRATEGY: 'Mínimas paradas', BCRC_CROSSOVER_OPERATOR_SBRP: 'BCRC' }

describe('operatorLabel', () => {
  it('usa el nombre legible y traduce los parámetros', () => {
    expect(operatorLabel('BCRC_CROSSOVER_OPERATOR_SBRP', LABELS)).toBe('BCRC')
    expect(operatorLabel('H_STUDENT_TO_FEWEST_STOPS_STRATEGY(school_weight=1.0)', LABELS)).toBe('Mínimas paradas (peso escuela 1.0)')
  })
  it('construye un nombre razonable si no lo conoce', () => {
    expect(operatorLabel('SWAP_MUTATION_OPERATOR_SBRP', {})).toBe('swap mutation')
    expect(operatorLabel(null, LABELS)).toBe('—')
  })
})
