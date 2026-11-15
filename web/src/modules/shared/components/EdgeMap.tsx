import { EDGE_LABELS, EDGE_STYLES } from '../edges'
import type { EdgeOrigin, InstanceGeometry, LabEdge } from '../types'

/** Leyenda de los tipos de arista (con la muestra de trazo de cada uno). */
export function EdgeLegend({ labels = EDGE_LABELS, kinds = ['A', 'B', 'AB', 'nueva'] }: {
  labels?: Partial<Record<EdgeOrigin, string>>
  kinds?: EdgeOrigin[]
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-body" aria-label="Leyenda de aristas">
      {kinds.map((kind) => (
        <li key={kind} className="flex items-center gap-1.5">
          <svg width="28" height="8" aria-hidden>
            <line x1="1" x2="27" y1="4" y2="4" stroke={EDGE_STYLES[kind].color} strokeWidth={3}
              strokeDasharray={EDGE_STYLES[kind].dash} strokeLinecap="round" />
          </svg>
          {labels[kind] ?? EDGE_LABELS[kind]}
        </li>
      ))}
    </ul>
  )
}

/** Mapa de una solución dibujada por aristas, cada una con el estilo de su origen (0 es la escuela). */
export function EdgeMap({ instance, edges, loads = {}, height = 360, label }: {
  instance: InstanceGeometry
  edges: LabEdge[]
  loads?: Record<string, number>
  height?: number
  label: string
}) {
  const all = [instance.school, ...instance.stops.map((stop) => [stop.x, stop.y] as [number, number])]
  const xs = all.map((point) => point[0])
  const ys = all.map((point) => point[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1
  const size = 1000
  const pad = 40
  const x = (value: number) => pad + ((value - minX) / span) * (size - 2 * pad)
  const y = (value: number) => size - pad - ((value - minY) / span) * (size - 2 * pad)
  const point = (id: number): [number, number] => {
    if (id === 0) return instance.school
    const stop = instance.stops.find((item) => item.id === id)
    return stop ? [stop.x, stop.y] : instance.school
  }
  const maxLoad = Math.max(1, ...Object.values(loads))
  // Las comunes debajo, para que se vean las heredadas y las nuevas
  const order: EdgeOrigin[] = ['AB', 'A', 'B', 'nueva']
  const sorted = [...edges].sort((a, b) => order.indexOf(a[2]) - order.indexOf(b[2]))

  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ maxHeight: height }} className="h-auto w-full" role="img" aria-label={label}>
      {sorted.map(([u, v, kind]) => {
        const [x1, y1] = point(u)
        const [x2, y2] = point(v)
        const style = EDGE_STYLES[kind]
        return (
          <line key={`${u}-${v}`} x1={x(x1)} y1={y(y1)} x2={x(x2)} y2={y(y2)} stroke={style.color}
            strokeWidth={style.width} strokeDasharray={style.dash} strokeLinecap="round">
            <title>{`${u === 0 ? 'Escuela' : `Parada ${u}`} – ${v === 0 ? 'escuela' : `parada ${v}`}: ${EDGE_LABELS[kind].toLowerCase()}`}</title>
          </line>
        )
      })}
      {instance.stops.map((stop) => {
        const load = loads[String(stop.id)] ?? 0
        return (
          <circle key={stop.id} cx={x(stop.x)} cy={y(stop.y)} r={load ? 7 + (load / maxLoad) * 9 : 5}
            fill={load ? 'var(--th-surface)' : 'transparent'} stroke={load ? 'var(--th-heading)' : 'var(--th-subtle)'}
            strokeWidth={load ? 2.5 : 1.5}>
            <title>{load ? `Parada ${stop.id}: ${load} estudiantes` : `Parada ${stop.id}: sin estudiantes`}</title>
          </circle>
        )
      })}
      <text x={x(instance.school[0])} y={y(instance.school[1])} dy="0.35em" textAnchor="middle" fontSize="42"
        fill="var(--th-heading)" stroke="var(--th-surface)" strokeWidth={4} paintOrder="stroke">★</text>
    </svg>
  )
}
