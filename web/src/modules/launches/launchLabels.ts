import type { LaunchInfo } from '../shared/types'

/** Nombre del tipo de lanzamiento: una configuración (evaluación), varias (comparación), rejilla o Resolver. */
export function launchKind(launch: Pick<LaunchInfo, 'type' | 'config_count'>) {
  if (launch.type === 'grid') return 'Rejilla de operadores'
  if (launch.type === 'solve') return 'Resolver'
  return launch.config_count > 1 ? 'Comparación' : 'Evaluación'
}

export function launchSummary(launch: LaunchInfo) {
  const configs = launch.type === 'grid' ? `${launch.config_count} combinaciones` : launch.configs.join(', ')
  return `${configs} · ${launch.instances} ${launch.instances === 1 ? 'instancia' : 'instancias'} × ${launch.seeds} ${launch.seeds === 1 ? 'semilla' : 'semillas'}`
}

/** Nombre de los factores de una rejilla de operadores (columnas de grid.csv). */
export const FACTOR_LABELS: Record<string, string> = {
  stop_assign_strategy: 'Reparto', route_generator_strategy: 'Rutas iniciales', selection_operator: 'Selección',
  crossover_operator: 'Cruce', mutation_operator: 'Mutación', replacement_operator: 'Reemplazo',
  diversity_operator: 'Diversidad', assignment_improvement_operator: 'Mejora de la asignación',
}
export const factorLabel = (factor: string) => FACTOR_LABELS[factor] ?? factor
