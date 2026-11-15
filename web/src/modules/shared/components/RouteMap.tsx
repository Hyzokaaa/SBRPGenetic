import { useMemo, useState } from 'react'
import type { InstanceGeometry } from '../types'
import { ROUTE_COLORS } from '../colors'

interface Props {
  instance: InstanceGeometry
  routes?: number[][]
  loads?: Record<string, number>
  highlight?: number | null
  onHighlight?: (route: number | null) => void
  showStudents?: boolean
  /** Distancia máxima a pie: dibuja alrededor de cada parada el círculo de estudiantes que pueden llegar a ella. */
  walkRadius?: number
  height?: number
}

/** Mapa de la instancia y de las rutas de una solución: escuela (★), paradas y rutas numeradas. */
export function RouteMap({ instance, routes = [], loads = {}, highlight = null, onHighlight, showStudents = false,
  walkRadius, height = 420 }: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const active = highlight ?? hovered
  const points = useMemo(() => {
    const all = [instance.school, ...instance.stops.map((stop) => [stop.x, stop.y] as [number, number])]
    if (showStudents) all.push(...instance.students)
    const xs = all.map((point) => point[0])
    const ys = all.map((point) => point[1])
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
  }, [instance, showStudents])

  const size = 1000
  const pad = 40
  const span = Math.max(points.maxX - points.minX, points.maxY - points.minY) || 1
  const x = (value: number) => pad + ((value - points.minX) / span) * (size - 2 * pad)
  const y = (value: number) => size - pad - ((value - points.minY) / span) * (size - 2 * pad)
  const stops = new Map(instance.stops.map((stop) => [stop.id, stop]))
  const maxLoad = Math.max(1, ...Object.values(loads))
  const [sx, sy] = instance.school

  const setActive = (route: number | null) => {
    setHovered(route)
    onHighlight?.(route)
  }

  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ maxHeight: height }} className="h-auto w-full" role="img"
      aria-label={`Mapa de ${instance.name}: escuela, ${instance.stops.length} paradas y ${routes.length} rutas`}>
      {walkRadius != null && instance.stops.map((stop) => (
        <circle key={`w${stop.id}`} cx={x(stop.x)} cy={y(stop.y)} r={(walkRadius / span) * (size - 2 * pad)}
          fill="var(--th-brand)" fillOpacity={0.05} stroke="var(--th-brand)" strokeOpacity={0.25} strokeDasharray="4 4" />
      ))}
      {showStudents && instance.students.map(([px, py], index) => (
        <circle key={`s${index}`} cx={x(px)} cy={y(py)} r={3} fill="var(--th-subtle)" opacity={0.35} />
      ))}
      {routes.map((route, index) => {
        const path = [[sx, sy], ...route.map((id) => [stops.get(id)?.x ?? sx, stops.get(id)?.y ?? sy]), [sx, sy]]
        const dimmed = active !== null && active !== index
        return (
          <polyline key={`r${index}`} points={path.map(([px, py]) => `${x(px)},${y(py)}`).join(' ')} fill="none"
            stroke={ROUTE_COLORS[index % ROUTE_COLORS.length]} strokeWidth={active === index ? 7 : 4}
            strokeLinejoin="round" opacity={dimmed ? 0.15 : 0.9} style={{ cursor: 'pointer' }}
            onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)}>
            <title>{`Ruta ${index + 1}: ${route.length} paradas`}</title>
          </polyline>
        )
      })}
      {instance.stops.map((stop) => {
        const load = loads[String(stop.id)] ?? 0
        const radius = load ? 7 + (load / maxLoad) * 9 : 6
        return (
          <circle key={stop.id} cx={x(stop.x)} cy={y(stop.y)} r={radius}
            fill={load ? 'var(--th-surface)' : 'transparent'} stroke={load ? 'var(--th-heading)' : 'var(--th-subtle)'}
            strokeWidth={load ? 2.5 : 1.5}>
            <title>{load ? `Parada ${stop.id}: ${load} estudiantes` : `Parada ${stop.id}: sin estudiantes`}</title>
          </circle>
        )
      })}
      {routes.map((route, index) => {
        const first = stops.get(route[0])
        if (!first) return null
        return (
          <g key={`n${index}`} pointerEvents="none" opacity={active !== null && active !== index ? 0.25 : 1}>
            <circle cx={x(first.x)} cy={y(first.y) - 26} r={15} fill={ROUTE_COLORS[index % ROUTE_COLORS.length]} />
            <text x={x(first.x)} y={y(first.y) - 26} dy="0.35em" textAnchor="middle" fontSize="16" fontWeight="700"
              fill="#fff">{index + 1}</text>
          </g>
        )
      })}
      <text x={x(sx)} y={y(sy)} dy="0.35em" textAnchor="middle" fontSize="42" fill="var(--th-heading)"
        stroke="var(--th-surface)" strokeWidth={4} paintOrder="stroke">★</text>
    </svg>
  )
}
