/** Factores de una rejilla: clave de la configuración, familia de operadores y nombre. */
export const GRID_FACTORS: [string, string, string][] = [
  ['stop_assign_strategy', 'assignment', 'Reparto'], ['route_generator_strategy', 'route_generator', 'Rutas iniciales'],
  ['selection_operator', 'selection', 'Selección'], ['crossover_operator', 'crossover', 'Cruce'],
  ['mutation_operator', 'mutation', 'Mutación'], ['replacement_operator', 'replacement', 'Reemplazo'],
  ['diversity_operator', 'diversity', 'Diversidad'],
]

export interface GridSettings {
  base: string
  factors: Record<string, string[]>
  population: number
  maxIter: number
}

/** Número de combinaciones: el producto de los niveles elegidos de cada factor que varía. */
export const combinations = (factors: Record<string, string[]>) =>
  Object.values(factors).reduce((total, levels) => total * levels.length, Object.keys(factors).length ? 1 : 0)
