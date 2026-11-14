import { signedPercent } from '../shared/format'
import type { GapDistribution } from '../shared/types'
import { wColor } from './colors'

const WIDTH = 520
const HEIGHT = 280
const MARGIN = { top: 12, right: 12, bottom: 40, left: 52 }

/** Paso "redondo" (1, 2 o 5 por una potencia de 10) para unas 5 marcas en el eje. */
function niceStep(range: number) {
  const raw = range / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 5, 10].find((factor) => factor * power >= raw) ?? 10) * power
}

/** Diagrama de caja del gap por distancia a pie: caja = cuartiles, línea = mediana, punto = media. */
export function GapBoxPlot({ groups }: { groups: GapDistribution[] }) {
  const step = niceStep(Math.max(0, ...groups.map((group) => group.max)) - Math.min(0, ...groups.map((group) => group.min)) || 0.01)
  const low = Math.floor(Math.min(0, ...groups.map((group) => group.min)) / step) * step
  const high = Math.ceil(Math.max(0, ...groups.map((group) => group.max)) / step) * step
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const plotWidth = WIDTH - MARGIN.left - MARGIN.right
  const y = (value: number) => MARGIN.top + ((high - value) / (high - low || 1)) * plotHeight
  const band = plotWidth / Math.max(1, groups.length)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, index) => low + index * step)

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img"
      aria-label="Diagrama de caja del gap sobre el mejor conocido según la distancia a pie">
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="var(--th-chart-grid)" />
          <text x={MARGIN.left - 6} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--th-muted)">
            {`${(tick * 100).toFixed(step < 0.01 ? 1 : 0)} %`}
          </text>
        </g>
      ))}
      <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(0)} y2={y(0)} stroke="var(--th-muted)" strokeDasharray="4 3" />
      {groups.map((group, index) => {
        const center = MARGIN.left + band * (index + 0.5)
        const half = Math.min(36, band * 0.28)
        const color = wColor(group.w)
        return (
          <g key={group.w}>
            <title>
              {`w = ${group.w} (${group.n} instancias): mediana ${signedPercent(group.median)}, media ${signedPercent(group.mean)}, ` +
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
              {`w = ${group.w}`}
            </text>
            <text x={center} y={HEIGHT - MARGIN.bottom + 32} textAnchor="middle" fontSize="10" fill="var(--th-muted)">
              {`${group.n} inst.`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
