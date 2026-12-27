const PARAMETER_LABELS: Record<string, string> = {
  school_weight: 'peso escuela', neighbors: 'vecinas', random_probability: 'p', pressure: 'presión',
  stagnation: 'k', fraction: 'fracción',
}

/**
 * Nombre legible de un operador del enumerado, con sus parámetros si los lleva
 * («H_STUDENT_TO_FEWEST_STOPS_STRATEGY(school_weight=1.0)» → «Mínimas paradas (peso escuela 1.0)»).
 * labels viene de /api/meta.
 */
export function operatorLabel(spec: string | null | undefined, labels: Record<string, string>) {
  if (!spec) return '—'
  const [base, params] = spec.split('(')
  const name = labels[base] ?? base.replace(/_OPERATOR|_SBRP|_STRATEGY/g, '').replace(/_/g, ' ').toLowerCase()
  if (!params) return name
  const pairs = params.replace(/\)$/, '').split(', ').filter((part) => part.includes('=')).map((part) => part.split('='))
  return `${name} (${pairs.map(([key, value]) => `${PARAMETER_LABELS[key] ?? key} ${value}`).join(', ')})`
}

/** Fuente del mejor valor conocido (columna source de data/instances/best_known.csv). */
export const SOURCE_LABELS: Record<string, string> = {
  mip: 'MIP de Schittekat et al. (2013)', grasp_vnd: 'GRASP+VND de Schittekat et al. (2013)',
  exact_2014: 'método exacto de Kinable et al. (2014)', pals_2020: 'PALS de Calvete et al. (2020)',
  hill_climbing_2020: 'escalada de Pérez Pérez (2020)',
  hils_2025: 'HILS de da Costa e Silva et al. (2025)',
  hils_2025_bae: 'HILS de da Costa e Silva et al. (2025), todos sus experimentos',
  grasp_ils_2026: 'GRASP-ILS de Nascimento Neto y Prata (2026)',
}
