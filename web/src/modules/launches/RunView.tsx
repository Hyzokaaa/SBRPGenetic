import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useApi } from '../shared/api'
import { useLabels } from '../shared/appDataContext'
import { buttonClass } from '../shared/styles'
import { ChartFrame } from '../shared/components/ChartFrame'
import { KpiCard } from '../shared/components/KpiCard'
import { RouteMap } from '../shared/components/RouteMap'
import { RouteTable } from '../shared/components/RouteTable'
import { routeRows } from '../shared/routes'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, signedPercent } from '../shared/format'
import { operatorLabel } from '../shared/labels'
import type { InstanceGeometry, LaunchType, RunDetail } from '../shared/types'

const STOP_REASONS: Record<string, string> = {
  max_iter: 'alcanzó el máximo de generaciones', stagnation: 'se detuvo por estancamiento',
}

function Revalidation({ run }: { run: RunDetail }) {
  const check = run.revalidation
  if (!check.available) return <p className="text-sm text-muted">{check.message}</p>
  const same = run.value != null && Math.abs(check.value - run.value) < 1e-6
  return check.violations.length === 0 ? (
    <p className="text-sm text-good">
      ✓ Factible con el validador actual{same ? ' y la distancia recalculada coincide con la guardada.' : `; distancia recalculada ${fixed(check.value)}.`}
    </p>
  ) : (
    <div className="text-sm text-bad">
      <p className="font-medium">✕ Infactible con el validador actual:</p>
      <ul className="mt-1 list-disc pl-5">{check.violations.map((violation) => <li key={violation}>{violation}</li>)}</ul>
    </div>
  )
}

/** Corrida guardada: cifras, mapa de la solución, rutas, revalidación y acciones (repetir, ir a la instancia). */
export function RunView({ run, type }: { run: RunDetail; type: LaunchType }) {
  const labels = useLabels()
  const geometry = useApi<InstanceGeometry>(`/api/instances/${run.instance}`)
  const [highlight, setHighlight] = useState<number | null>(null)
  const rows = useMemo(() => (geometry.data ? routeRows(geometry.data, run.routes, run.loads) : []), [geometry.data, run])
  const bestKnown = geometry.data?.best_known ?? null
  const gap = bestKnown && run.value != null ? run.value / bestKnown - 1 : null
  // En las rejillas, config<N> es una combinación de la rejilla, no la configuración del repositorio
  const repositoryConfig = type !== 'grid'
  const rerun = `/resolver?instancia=${run.instance}&config=${run.config}&semilla=${run.seed ?? 1}`

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Distancia total" value={fixed(run.value)}
          detail={bestKnown != null ? <>mejor conocido {fixed(bestKnown)}</> : 'sin mejor valor conocido'} />
        <KpiCard label="Gap sobre el mejor conocido" value={signedPercent(gap)}
          detail={gap == null ? '' : gap < -0.0005 ? 'mejora el mejor conocido' : Math.abs(gap) <= 0.0005 ? 'iguala el mejor conocido' : 'por encima del mejor conocido'} />
        <KpiCard label="Tiempo" value={`${fixed(run.execution_time, 1)} s`}
          detail={run.stop_reason ? `${STOP_REASONS[run.stop_reason] ?? run.stop_reason}${run.iteration != null ? ` · mejor en la generación ${run.iteration}` : ''}` : undefined} />
        <KpiCard label="Reparto ganador" value={<span className="block text-base leading-snug">{run.assignment ? operatorLabel(run.assignment, labels) : 'reparto único'}</span>}
          detail={run.assignment_changes ? `${run.assignment_changes} paradas cerradas o sustituidas por la mejora` : 'sin cambios de la mejora de la asignación'} />
      </div>

      <section className="rounded-xl border border-line-soft bg-surface p-4" aria-label="Validación">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-heading">Validación</h2>
            <p className="text-sm text-body">
              Al ejecutarse: {run.feasible ? 'factible' : <span className="font-medium text-bad">infactible{run.violations ? ` (${run.violations})` : ''}</span>}
              {run.seed != null && <> · semilla {run.seed}</>}
            </p>
            <Revalidation run={run} />
          </div>
          <div className="flex flex-wrap gap-2">
            {repositoryConfig && run.seed != null && (
              <Link to={rerun} className={buttonClass.secondary}
                title="Abre Resolver con la misma instancia, configuración y semilla. Usa la configuración actual del repositorio: si cambió desde este lanzamiento, el resultado puede diferir.">
                Repetir con la misma semilla
              </Link>
            )}
            <Link to={`/instancias/${run.instance}`} className={buttonClass.secondary}>Ver la instancia</Link>
            {repositoryConfig && <Link to={`/configuraciones/${run.config}`} className={buttonClass.secondary}>Ver {run.config}</Link>}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        <ChartFrame className="lg:col-span-3" title="Solución guardada"
          description="Pasa por una ruta para resaltarla; ★ escuela, círculos: paradas (tamaño según estudiantes).">
          {geometry.error ? <ErrorState message={geometry.error.message} onRetry={geometry.retry} /> : geometry.data
            ? <RouteMap instance={geometry.data} routes={run.routes} loads={run.loads} highlight={highlight} onHighlight={setHighlight} />
            : <Skeleton className="h-96" />}
        </ChartFrame>
        <section className="lg:col-span-2" aria-label="Rutas">
          <h2 className="mb-2 text-sm font-semibold text-heading">Rutas ({rows.length})</h2>
          <RouteTable rows={rows} capacity={geometry.data?.capacity}
            onSelect={(index) => setHighlight((value) => (value === index ? null : index))} />
        </section>
      </div>
    </div>
  )
}
