import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { postJson, useApi } from '../shared/api'
import { useAppData, useLabels } from '../shared/appDataContext'
import { ChartFrame } from '../shared/components/ChartFrame'
import { DataTable, type Column } from '../shared/components/DataTable'
import { KpiCard } from '../shared/components/KpiCard'
import { PageHeader } from '../shared/components/PageHeader'
import { RouteMap } from '../shared/components/RouteMap'
import { RouteTable } from '../shared/components/RouteTable'
import { routeRows } from '../shared/routes'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { Tabs } from '../shared/components/Tabs'
import { fixed, instanceShort, launchDate, percent, signedPercent } from '../shared/format'
import { operatorLabel } from '../shared/labels'
import type { ConfigDetail, ConfigSummary, InstanceGeometry, InstanceList, OperatorFamilies, ProgressEvent } from '../shared/types'
import { useJob } from '../shared/useJob'
import { ConvergenceChart } from './ConvergenceChart'

const DEFAULT_INSTANCE = 'inst54-7s20-100-c50-w20'

/** Operadores que se pueden cambiar sin crear una configuración: clave, familia y etiqueta. */
const OPERATOR_FIELDS: [string, string, string][] = [
  ['stop_assign_strategy', 'assignment', 'Reparto'], ['route_generator_strategy', 'route_generator', 'Rutas iniciales'],
  ['selection_operator', 'selection', 'Selección'], ['crossover_operator', 'crossover', 'Cruce'],
  ['mutation_operator', 'mutation', 'Mutación'], ['replacement_operator', 'replacement', 'Reemplazo'],
  ['diversity_operator', 'diversity', 'Diversidad'], ['assignment_improvement_operator', 'assignment_improvement', 'Mejora de la asignación'],
]

const fieldClass = 'rounded-lg border border-line bg-surface px-3 py-2 text-sm text-heading focus:outline-2 focus:outline-primary disabled:opacity-60'

const progressColumns: Column<ProgressEvent>[] = [
  { key: 'step', header: 'Paso', numeric: true, render: (row) => row.step },
  { key: 'phase', header: 'Reparto', numeric: true, render: (row) => row.phase + 1 },
  { key: 'generation', header: 'Generación', numeric: true, render: (row) => row.generation },
  { key: 'best', header: 'Mejor encontrada', numeric: true, render: (row) => fixed(row.best) },
  { key: 'pop', header: 'Mejor de la población', numeric: true, render: (row) => fixed(row.population_best) },
  { key: 'diversity', header: 'Diversidad', numeric: true, render: (row) => percent(row.diversity, 0) },
]

export function SolvePage() {
  const [params, setParams] = useSearchParams()
  const labels = useLabels()
  const { meta, refreshJobs } = useAppData()
  const instances = useApi<InstanceList>('/api/instances')
  const configs = useApi<ConfigSummary[]>('/api/configs')
  const jobId = params.get('trabajo')
  const live = useJob(jobId)
  const running = live.job?.status === 'running'

  // Entradas: las del trabajo que se está viendo o las de la URL
  const instance = live.job?.params.instance ?? params.get('instancia') ?? DEFAULT_INSTANCE
  const config = live.job?.params.config ?? params.get('config') ?? meta?.recommended_config ?? 'config19'
  const seed = live.job?.params.seed ?? Number(params.get('semilla') ?? 1)
  const [advanced, setAdvanced] = useState(false)
  const [population, setPopulation] = useState<number | ''>('')
  const [generations, setGenerations] = useState<number | ''>('')
  const [operators, setOperators] = useState<Record<string, string>>({})
  const families = useApi<OperatorFamilies>(advanced ? '/api/operators' : null)
  const configDetail = useApi<ConfigDetail>(advanced ? `/api/configs/${config}` : null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [highlight, setHighlight] = useState<number | null>(null)
  const geometryRequest = useApi<InstanceGeometry>(`/api/instances/${instance}`)
  // Solo vale el mapa de la instancia que se está viendo (al abrir un trabajo, la instancia cambia al cargarlo)
  const geometry = { ...geometryRequest, data: geometryRequest.data?.name === instance ? geometryRequest.data : null }
  const selectedConfig = configs.data?.find((item) => item.name === config)
  const changes = [population !== '', generations !== ''].filter(Boolean).length + Object.keys(operators).length

  useEffect(() => setHighlight(null), [jobId])

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    next.delete('trabajo')
    setParams(next, { replace: true })
  }

  const start = async () => {
    setSubmitError(null)
    try {
      const overrides: Record<string, number> = {}
      if (population !== '') overrides.initial_population_size = population
      if (generations !== '') overrides.max_iter = generations
      const job = await postJson<{ id: string }>('/api/jobs', { type: 'solve', instance, config, seed, overrides, operators })
      const next = new URLSearchParams(params)
      next.set('instancia', instance)
      next.set('config', config)
      next.set('semilla', String(seed))
      next.set('trabajo', job.id)
      setParams(next)
      refreshJobs()
    } catch (error) {
      setSubmitError((error as Error).message)
    }
  }

  const stop = async () => {
    if (jobId) await postJson(`/api/jobs/${jobId}/cancel`).catch(() => {})
    refreshJobs()
  }

  const last = live.progress[live.progress.length - 1]
  const phasesTotal = live.job?.progress.phases_total ?? Math.max(1, live.labels.length)
  const maxIter = live.job?.progress.max_iter ?? selectedConfig?.max_iter ?? 1
  const totalSteps = phasesTotal * (maxIter + 1)
  const fraction = live.job?.status === 'done' ? 1 : last ? Math.min(1, (last.step + 1) / totalSteps) : 0
  const bestKnown = geometry.data?.best_known ?? null
  const best = live.best
  const gap = best && bestKnown ? best.fitness / bestKnown - 1 : null
  const currentPhase = last?.phase ?? 0
  const phaseLabel = live.labels[currentPhase]
  // El genético híbrido usa todo el portafolio en una sola ejecución: no lo recorre reparto a reparto
  const hybrid = selectedConfig?.algorithm === 'HYBRID_GA'
  const mixed = hybrid && !live.job?.params.operators?.stop_assign_strategy
  const rows = useMemo(() => (geometry.data && best ? routeRows(geometry.data, best.routes, best.loads) : []),
    [geometry.data, best])

  const readOnly = meta?.read_only ?? false

  return (
    <>
      <PageHeader title="Resolver" objective="Ejecuta el algoritmo sobre una instancia y sigue su evolución en tiempo real" />

      <section aria-label="Entradas" className="mb-5 rounded-xl border border-line-soft bg-surface p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-medium text-muted">
            Instancia
            <select className={fieldClass} value={instance} disabled={running} onChange={(event) => update('instancia', event.target.value)}>
              {(instances.data?.instances ?? []).map((item) => (
                <option key={item.name} value={item.name}>
                  {instanceShort(item.name)} · {item.stops} paradas · {item.students} estudiantes · w {item.w}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-64 flex-[1.4] flex-col gap-1 text-xs font-medium text-muted">
            Configuración
            <select className={fieldClass} value={config} disabled={running} onChange={(event) => update('config', event.target.value)}>
              {(configs.data ?? []).map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}{item.recommended ? ' · recomendada' : ''} · {item.description.assignment}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-24 flex-col gap-1 text-xs font-medium text-muted">
            Semilla
            <input type="number" min={0} className={fieldClass} value={seed} disabled={running}
              onChange={(event) => update('semilla', event.target.value)} />
          </label>
          <button type="button" onClick={() => setAdvanced((value) => !value)} aria-expanded={advanced}
            className="rounded-lg border border-line px-3 py-2 text-sm text-body hover:bg-surface-hover">
            ⚙ Avanzado · {changes ? `${changes} cambio${changes > 1 ? 's' : ''}` : 'sin cambios'}
          </button>
          {running ? (
            <button type="button" onClick={stop} className="rounded-lg bg-bad-fill px-5 py-2 text-sm font-semibold text-white">
              ■ Detener
            </button>
          ) : (
            <button type="button" onClick={start} disabled={readOnly || !instances.data || !configs.data}
              title={readOnly ? 'Modo de solo lectura' : undefined}
              className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-contrast hover:bg-primary-hover disabled:opacity-50">
              ▶ Resolver
            </button>
          )}
        </div>
        {selectedConfig && (
          <p className="mt-3 text-xs text-muted">
            {selectedConfig.description.assignment} → {selectedConfig.description.search}
            {selectedConfig.description.improvement && <> → mejora: {selectedConfig.description.improvement.toLowerCase()}</>}
            {' · '}{selectedConfig.description.budget}
          </p>
        )}
        {advanced && (
          <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-line-soft pt-3">
            <label className="flex w-40 flex-col gap-1 text-xs font-medium text-muted">
              Población
              <input type="number" min={4} placeholder={String(selectedConfig?.population ?? '')} className={fieldClass}
                value={population} disabled={running} onChange={(event) => setPopulation(event.target.value ? Number(event.target.value) : '')} />
            </label>
            <label className="flex w-40 flex-col gap-1 text-xs font-medium text-muted">
              Generaciones{selectedConfig?.description.portfolio.length && !hybrid ? ' por reparto' : ''}
              <input type="number" min={1} placeholder={String(selectedConfig?.max_iter ?? '')} className={fieldClass}
                value={generations} disabled={running} onChange={(event) => setGenerations(event.target.value ? Number(event.target.value) : '')} />
            </label>
            {OPERATOR_FIELDS.map(([key, family, label]) => {
              const current = configDetail.data?.json[key] ?? (key === 'stop_assign_strategy' && configDetail.data?.json.stop_assign_portfolio ? 'portafolio' : undefined)
              const currentLabel = current === 'portafolio' ? `portafolio de ${configDetail.data?.description.portfolio.length} repartos`
                : current ? operatorLabel(typeof current === 'string' ? current : (current as { name: string }).name, labels) : 'ninguno'
              return (
                <label key={key} className="flex w-52 flex-col gap-1 text-xs font-medium text-muted">
                  {label}
                  <select className={fieldClass} value={operators[key] ?? ''} disabled={running || !families.data}
                    onChange={(event) => setOperators((value) => {
                      const next = { ...value }
                      if (event.target.value) next[key] = event.target.value
                      else delete next[key]
                      return next
                    })}>
                    <option value="">Como en {config} ({currentLabel})</option>
                    {(families.data?.families[family] ?? []).map((item) => <option key={item.name} value={item.name}>{item.label}</option>)}
                  </select>
                </label>
              )
            })}
            {changes > 0 && (
              <button type="button" onClick={() => { setPopulation(''); setGenerations(''); setOperators({}) }}
                className="pb-2 text-xs font-medium text-primary">
                Restablecer los valores de {config}
              </button>
            )}
            {operators.stop_assign_strategy && configDetail.data?.json.stop_assign_portfolio != null && (
              <p className="w-full text-xs text-muted">Con un reparto elegido, se usa solo ese en lugar del portafolio.</p>
            )}
          </div>
        )}
        {submitError && <p role="alert" className="mt-3 text-sm text-bad">{submitError}</p>}
      </section>

      {!jobId && (
        geometry.data ? (
          <div className="grid gap-4 lg:grid-cols-5">
            <ChartFrame className="lg:col-span-3" title={`Instancia ${instanceShort(instance)}`}
              description={`${geometry.data.stops.length} paradas · ${geometry.data.students.length} estudiantes · capacidad ${geometry.data.capacity} · w ${geometry.data.w}`}>
              <RouteMap instance={geometry.data} showStudents />
            </ChartFrame>
            <div className="lg:col-span-2">
              <EmptyState title="Listo para resolver">
                Elige la instancia, la configuración y la semilla, y pulsa <strong>Resolver</strong>. Verás el mapa de la mejor
                solución y la convergencia en tiempo real; el resultado se guarda como un lanzamiento.
                {bestKnown != null && <> El mejor valor conocido de esta instancia es <strong>{fixed(bestKnown)}</strong>.</>}
              </EmptyState>
            </div>
          </div>
        ) : geometry.error ? <ErrorState message={geometry.error.message} onRetry={geometry.retry} /> : <Skeleton className="h-96" />
      )}

      {jobId && live.error && !live.job && <ErrorState message={live.error} />}

      {jobId && live.job && (
        <div className="space-y-4">
          <section aria-label="Progreso" className="rounded-xl border border-line-soft bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-heading">
                {live.job.status === 'running' && (last
                  ? phasesTotal > 1
                    ? <>Reparto {currentPhase + 1} de {phasesTotal}{phaseLabel ? ` (${operatorLabel(phaseLabel, labels).toLowerCase()})` : ''} · generación {last.generation} de {maxIter}</>
                    : <>Generación {last.generation} de {maxIter} como máximo</>
                  : hybrid ? 'Creando la población inicial y mejorando cada solución…' : 'Preparando la ejecución…')}
                {live.job.status === 'done' && 'Terminado'}
                {live.job.status === 'cancelled' && 'Detenido'}
                {live.job.status === 'failed' && 'Falló'}
              </span>
              <span className="tabular text-xs text-muted">{percent(fraction, 0)}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-soft" role="progressbar" aria-valuenow={Math.round(fraction * 100)}
              aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full transition-all ${live.job.status === 'failed' ? 'bg-bad-fill' : 'bg-primary'}`}
                style={{ width: `${fraction * 100}%` }} />
            </div>
            {live.job.status === 'done' && live.job.result && (
              <p className="mt-3 text-sm text-body">
                Guardado como lanzamiento <strong>{launchDate(live.job.result.launch_id)}</strong>
                {live.job.result.assignment && <> · reparto ganador: {operatorLabel(live.job.result.assignment, labels).toLowerCase()}</>}
                {live.job.result.assignment_changes > 0 && <> · {live.job.result.assignment_changes} paradas cerradas o sustituidas tras el algoritmo</>}
                {' · '}<Link to={`/lanzamientos/${live.job.result.launch_id}`} className="font-medium text-primary hover:underline">Ver en Lanzamientos ›</Link>
              </p>
            )}
            {live.job.status === 'failed' && <p role="alert" className="mt-3 text-sm text-bad">{live.job.error}</p>}
          </section>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Mejor distancia" value={best ? fixed(best.fitness) : '—'}
              detail={bestKnown != null ? <>mejor conocido {fixed(bestKnown)}</> : 'sin mejor valor conocido'} />
            <KpiCard label="Gap sobre el mejor conocido" value={gap == null ? '—' : signedPercent(gap)}
              detail={gap == null ? '' : gap < -0.0005 ? 'mejora el mejor conocido' : Math.abs(gap) <= 0.0005 ? 'iguala el mejor conocido' : 'por encima del mejor conocido'} />
            <KpiCard label="Diversidad de la población" value={last ? percent(last.diversity, 0) : '—'}
              detail="aristas distintas entre soluciones"
              info="Distancia media entre las rutas de pares de soluciones de la población: 0 % si todas son iguales, 100 % si no comparten ningún tramo. Si cae muy pronto, la población ha convergido." />
            <KpiCard label="Reparto" value={<span className="block text-base leading-snug">{phaseLabel ? operatorLabel(phaseLabel, labels) : selectedConfig?.description.assignment ?? '—'}</span>}
              detail={phasesTotal > 1 ? `${currentPhase + 1} de ${phasesTotal} del portafolio` : mixed ? 'mezclados en una sola ejecución' : 'reparto único'} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <ChartFrame className="lg:col-span-3" title="Mejor solución" description="Pasa por una ruta para resaltarla; ★ escuela, círculos: paradas (tamaño según estudiantes).">
              {geometry.data ? (
                best ? <RouteMap instance={geometry.data} routes={best.routes} loads={best.loads} highlight={highlight} onHighlight={setHighlight} />
                  : <Skeleton className="h-96" />
              ) : <Skeleton className="h-96" />}
            </ChartFrame>
            <ChartFrame className="lg:col-span-2" title="Convergencia" description={`Mejor distancia por generación${phasesTotal > 1 ? '; cada banda es un reparto del portafolio' : ''}.`}
              table={<DataTable rows={live.progress} columns={progressColumns} rowKey={(row) => String(row.step)} />}>
              {live.progress.length ? <ConvergenceChart progress={live.progress} bestKnown={bestKnown} phaseLabels={live.labels.map((label) => operatorLabel(label, labels))} />
                : <Skeleton className="h-72" />}
            </ChartFrame>
          </div>

          <Tabs tabs={[
            { id: 'rutas', label: `Rutas (${rows.length})`, content: (
              <RouteTable rows={rows} capacity={geometry.data?.capacity}
                onSelect={(index) => setHighlight((value) => (value === index ? null : index))} />) },
            { id: 'generaciones', label: 'Datos por generación', content: (
              <DataTable rows={live.progress} columns={progressColumns} rowKey={(row) => String(row.step)} />) },
          ]} />
        </div>
      )}
    </>
  )
}
