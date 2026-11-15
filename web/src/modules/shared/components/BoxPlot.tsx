import { signedPercent } from '../format'
import type { Distribution } from '../types'

export interface BoxGroup extends Distribution {
  key: string
  label: string
  sublabel?: string
  color: string
}

const WIDTH = 520
const HEIGHT = 280
const MARGIN = { top: 12, right: 12, bottom: 40, left: 52 }

/** Paso "redondo" (1, 2 o 5 por una potencia de 10) para unas 5 marcas en el eje. */
function niceStep(range: number) {
  const raw = range / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 5, 10].find((factor) => factor * power >= raw) ?? 10) * power
}

/** Diagrama de caja de gaps (fracciones): caja = cuartiles, línea gruesa = mediana, círculo = media, bigotes = extremos. */
export function BoxPlot({ groups, label }: { groups: BoxGroup[]; label: string }) {
  const shown = groups.filter((group) => group.n > 0)
  const mins = shown.map((group) => group.min ?? 0)
  const maxs = shown.map((group) => group.max ?? 0)
  const step = niceStep(Math.max(0, ...maxs) - Math.min(0, ...mins) || 0.01)
  const low = Math.floor(Math.min(0, ...mins) / step) * step
  const high = Math.ceil(Math.max(0, ...maxs) / step) * step
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const plotWidth = WIDTH - MARGIN.left - MARGIN.right
  const y = (value: number | null) => MARGIN.top + ((high - (value ?? 0)) / (high - low || 1)) * plotHeight
  const band = plotWidth / Math.max(1, shown.length)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, index) => low + index * step)

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label={label}>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="var(--th-chart-grid)" />
          <text x={MARGIN.left - 6} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--th-muted)">
            {`${(tick * 100).toFixed(step < 0.01 ? 1 : 0)} %`}
          </text>
        </g>
      ))}
      <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(0)} y2={y(0)} stroke="var(--th-muted)" strokeDasharray="4 3" />
      {shown.map((group, index) => {
        const center = MARGIN.left + band * (index + 0.5)
        const half = Math.min(36, band * 0.28)
        const color = group.color
        return (
          <g key={group.key}>
            <title>
              {`${group.label} (${group.n} instancias): mediana ${signedPercent(group.median)}, media ${signedPercent(group.mean)}, ` +
                `cuartiles ${signedPercent(group.q1)} a ${signedPercent(group.q3)}, de ${signedPercent(group.min)} a ${signedPercent(group.max)}`}
            </title>
            <line x1={center} x2={center} y1={y(group.max)} y2={y(group.min)} stroke={color} strokeWidth={1.5} />
            <line x1={center - half / 2} x2={center + half / 2} y1={y(group.max)} y2={y(group.max)} stroke={color} strokeWidth={1.5} />
            <line x1={center - half / 2} x2={center + half / 2} y1={y(group.min)} y2={y(group.min)} stroke={color} strokeWidth={1.5} />
            <rect x={center - half} y={y(group.q3)} width={half * 2} height={Math.max(2, y(group.q1) - y(group.q3))}
              rx={3} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.5} />
            <line x1={center - half} x2={center + half} y1={y(group.median)} y2={y(group.median)} stroke={color} strokeWidth={2.5} />
            <circle cx={center} cy={y(group.mean)} r={3.5} fill="var(--th-surface)" stroke={color} strokeWidth={2} />
            <text x={center} y={HEIGHT - MARGIN.bottom + 18} textAnchor="middle" fontSize="12" fill="var(--th-body)">
              {group.label}
            </text>
            {group.sublabel && (
              <text x={center} y={HEIGHT - MARGIN.bottom + 32} textAnchor="middle" fontSize="10" fill="var(--th-muted)">
                {group.sublabel}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
