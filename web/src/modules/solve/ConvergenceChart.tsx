import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fixed } from '../shared/format'
import type { ProgressEvent } from '../shared/types'

interface Props {
  progress: ProgressEvent[]
  bestKnown: number | null
  phaseLabels: string[]
}

/**
 * Convergencia: mejor distancia encontrada (global) y mejor de la población en cada generación, con el mejor valor
 * conocido como referencia y una banda por cada reparto del portafolio (las generaciones se reinician en cada uno).
 */
export function ConvergenceChart({ progress, bestKnown, phaseLabels }: Props) {
  const phases: { phase: number; start: number; end: number }[] = []
  for (const point of progress) {
    const last = phases[phases.length - 1]
    if (!last || last.phase !== point.phase) phases.push({ phase: point.phase, start: point.step, end: point.step })
    else last.end = point.step
  }
  const values = progress.flatMap((point) => [point.best, point.population_best]).filter((v): v is number => v != null)
  if (bestKnown != null) values.push(bestKnown)
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 1
  const margin = (high - low) * 0.08 || 1

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={progress} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
        <CartesianGrid stroke="var(--th-chart-grid)" />
        {phases.length > 1 && phases.map((phase) => (
          <ReferenceArea key={phase.phase} x1={phase.start} x2={phase.end} fill={phase.phase % 2 ? 'var(--th-neutral-soft)' : 'transparent'}
            fillOpacity={0.6} label={{ value: `R${phase.phase + 1}`, position: 'insideTop', fill: 'var(--th-muted)', fontSize: 10 }} />
        ))}
        <XAxis dataKey="step" tick={{ fill: 'var(--th-muted)', fontSize: 11 }} stroke="var(--th-border)"
          label={{ value: 'Generaciones acumuladas', position: 'insideBottom', offset: -2, fill: 'var(--th-muted)', fontSize: 11 }} height={36} />
        <YAxis domain={[low - margin, high + margin]} tickFormatter={(value: number) => fixed(value, 0)}
          tick={{ fill: 'var(--th-muted)', fontSize: 11 }} stroke="var(--th-border)" width={52} />
        {bestKnown != null && (
          <ReferenceLine y={bestKnown} stroke="var(--th-good)" strokeDasharray="5 4"
            label={{ value: `Mejor conocido ${fixed(bestKnown)}`, position: 'insideTopRight', fill: 'var(--th-good)', fontSize: 11 }} />
        )}
        <Tooltip
          contentStyle={{ background: 'var(--th-surface)', border: '1px solid var(--th-border)', borderRadius: 8, fontSize: 12 }}
          labelFormatter={(step) => {
            const point = progress.find((item) => item.step === step)
            if (!point) return ''
            const label = phaseLabels[point.phase]
            return label ? `${label} · generación ${point.generation}` : `Generación ${point.generation}`
          }}
          formatter={(value, name) => [fixed(Number(value)), String(name)]}
        />
        <Line type="stepAfter" dataKey="best" name="Mejor encontrada" stroke="#2a78d6" strokeWidth={2.5} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="population_best" name="Mejor de la población" stroke="#eb6834" strokeWidth={1.5}
          dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}
