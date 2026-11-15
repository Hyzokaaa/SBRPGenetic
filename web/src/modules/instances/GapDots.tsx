import { signedPercent, launchDate } from '../shared/format'
import type { InstanceLaunchResult } from '../shared/types'

const ROW = 28
const MARGIN = { top: 8, right: 16, bottom: 30, left: 76 }
const WIDTH = 1100

function niceStep(range: number) {
  const raw = range / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 5, 10].find((factor) => factor * power >= raw) ?? 10) * power
}

/**
 * Gráfica de franjas: una fila por configuración y un punto por lanzamiento con el gap de su mejor resultado.
 * El punto relleno es el lanzamiento del Panorama.
 */
export function GapDots({ results, highlight, onSelect }: {
  results: InstanceLaunchResult[]
  highlight: string | null
  onSelect: (row: InstanceLaunchResult) => void
}) {
  const configs = [...new Set(results.map((row) => row.config))]
    .sort((a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, '')))
  const gaps = results.map((row) => row.gap).filter((gap): gap is number => gap != null)
  const step = niceStep(Math.max(0.001, Math.max(0, ...gaps) - Math.min(0, ...gaps)))
  const low = Math.floor(Math.min(0, ...gaps) / step) * step
  const high = Math.ceil(Math.max(0, ...gaps) / step) * step || step
  const height = MARGIN.top + configs.length * ROW + MARGIN.bottom
  const x = (value: number) => MARGIN.left + ((value - low) / (high - low)) * (WIDTH - MARGIN.left - MARGIN.right)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, index) => low + index * step)

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="h-auto w-full" role="img"
      aria-label="Gap de la instancia en cada configuración y lanzamiento">
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={x(tick)} x2={x(tick)} y1={MARGIN.top} y2={height - MARGIN.bottom} stroke="var(--th-chart-grid)" />
          <text x={x(tick)} y={height - MARGIN.bottom + 16} textAnchor="middle" fontSize="11" fill="var(--th-muted)">
            {`${(tick * 100).toFixed(step < 0.01 ? 1 : 0)} %`}
          </text>
        </g>
      ))}
      <line x1={x(0)} x2={x(0)} y1={MARGIN.top} y2={height - MARGIN.bottom} stroke="var(--th-muted)" strokeDasharray="4 3" />
      {configs.map((config, index) => {
        const y = MARGIN.top + index * ROW + ROW / 2
        return (
          <g key={config}>
            <text x={MARGIN.left - 10} y={y} dy="0.32em" textAnchor="end" fontSize="12" fill="var(--th-body)">{config}</text>
            <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y} y2={y} stroke="var(--th-border-soft)" />
            {results.filter((row) => row.config === config && row.gap != null).map((row) => {
              const main = row.launch === highlight
              return (
                <g key={row.launch} style={{ cursor: 'pointer' }} onClick={() => onSelect(row)}>
                  <title>{`${config} · lanzamiento ${launchDate(row.launch)}: gap ${signedPercent(row.gap)} (media ${signedPercent(row.gap_mean)})`}</title>
                  <circle cx={x(row.gap!)} cy={y} r={12} fill="transparent" />
                  <circle cx={x(row.gap!)} cy={y} r={main ? 6 : 5} fill={main ? 'var(--th-brand)' : 'var(--th-surface)'}
                    stroke="var(--th-brand)" strokeWidth={2} />
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}
