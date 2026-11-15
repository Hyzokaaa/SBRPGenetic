import type { InstanceGeometry } from './types'

export interface RouteRow {
  index: number
  stops: number[]
  students: number
  length: number
}

/** Paradas, estudiantes y longitud de cada ruta (cerrada: sale de la escuela y vuelve a ella). */
export function routeRows(instance: InstanceGeometry, routes: number[][], loads: Record<string, number>): RouteRow[] {
  const stops = new Map(instance.stops.map((stop) => [stop.id, stop]))
  const [sx, sy] = instance.school
  return routes.map((route, index) => {
    const known = route.filter((id) => stops.has(id))
    const points = [[sx, sy], ...known.map((id) => [stops.get(id)!.x, stops.get(id)!.y]), [sx, sy]]
    const length = points.slice(1).reduce((total, [x, y], i) => total + Math.hypot(x - points[i][0], y - points[i][1]), 0)
    return { index, stops: route, students: route.reduce((total, id) => total + (loads[String(id)] ?? 0), 0), length }
  })
}
