import { useNavigate } from 'react-router'
import { CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { fixed, instanceShort, signedPercent } from '../shared/format'
import type { OverviewInstance } from '../shared/types'
import { wColor } from './colors'

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload: OverviewInstance }[] }) {
  if (!active || !payload?.length) return null
  const item = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface p-2.5 text-xs shadow-lg">
      <div className="font-semibold text-heading">{instanceShort(item.name)}</div>
      <div className="text-muted">
        {item.stops} paradas · {item.students} estudiantes · w {item.w}
      </div>
      <div className="tabular mt-1 text-body">
        Gap {signedPercent(item.gap)} · nuestro {fixed(item.best)} · mejor conocido {fixed(item.best_known)}
      </div>
      <div className="mt-1 text-primary">Clic para abrir la instancia</div>
    </div>
  )
}

/** Gap de cada instancia según su número de estudiantes, coloreado por distancia a pie; clic → ficha. */
export function GapScatter({ instances }: { instances: OverviewInstance[] }) {
  const navigate = useNavigate()
  const groups = [...new Set(instances.map((item) => item.w))].sort((a, b) => a - b)
  // Marcas redondas cada 5 puntos porcentuales, cubriendo todos los gaps
  const gaps = instances.flatMap((item) => (item.gap == null ? [] : [item.gap]))
  const low = Math.floor(Math.min(0, ...gaps) / 0.05) * 0.05
  const high = Math.ceil(Math.max(0, ...gaps) / 0.05) * 0.05
  const ticks = Array.from({ length: Math.round((high - low) / 0.05) + 1 }, (_, index) => low + index * 0.05)
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ScatterChart margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
        <CartesianGrid stroke="var(--th-chart-grid)" />
        <XAxis
          type="number"
          dataKey="students"
          scale="log"
          domain={['dataMin', 'dataMax']}
          ticks={[25, 50, 100, 200, 400, 800, 1600]}
          tick={{ fill: 'var(--th-muted)', fontSize: 11 }}
          stroke="var(--th-border)"
          label={{ value: 'Estudiantes (escala logarítmica)', position: 'insideBottom', offset: -4, fill: 'var(--th-muted)', fontSize: 11 }}
          height={40}
        />
        <YAxis
          type="number"
          dataKey="gap"
          domain={[low, high]}
          ticks={ticks}
          tickFormatter={(value: number) => `${(value * 100).toFixed(0)} %`}
          tick={{ fill: 'var(--th-muted)', fontSize: 11 }}
          stroke="var(--th-border)"
          width={48}
        />
        <Tooltip content={<PointTooltip />} cursor={{ strokeDasharray: '3 3' }} />
        <Legend
          verticalAlign="top"
          height={28}
          itemSorter={(item) => Number(String(item.value).replace('w = ', ''))}
          formatter={(value: string) => <span className="text-xs text-body">{value}</span>}
        />
        {groups.map((w) => (
          <Scatter
            key={w}
            name={`w = ${w}`}
            data={instances.filter((item) => item.w === w && item.gap != null)}
            fill={wColor(w)}
            stroke="var(--th-surface)"
            strokeWidth={1.5}
            cursor="pointer"
            isAnimationActive={false}
            onClick={(point: { payload?: OverviewInstance }) =>
              point.payload && navigate(`/instancias/${point.payload.name}`)
            }
          />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  )
}
