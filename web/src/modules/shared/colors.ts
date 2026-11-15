/** Colores categóricos en orden fijo para las rutas (se repiten a partir de la novena, que va numerada). */
export const ROUTE_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']

/** Color de una serie (configuración) por su posición fija en la lista, nunca por su posición en un ranking. */
export const seriesColor = (index: number) => ROUTE_COLORS[index % ROUTE_COLORS.length]

/** Estados de una instancia respecto al mejor valor conocido, con su texto. */
export const STATUS_LABELS = {
  optimal: 'Óptimo alcanzado',
  best_known: 'Iguala el mejor conocido',
  new_best: 'Nuevo mejor conocido',
  above: 'Por encima',
  unknown: 'Sin resultado',
} as const
