import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, postJson, useApi } from '../shared/api'
import { useAppData } from '../shared/appDataContext'
import { Badge, Field, NumberInput, Segmented } from '../shared/components/Controls'
import { KpiCard } from '../shared/components/KpiCard'
import { PageHeader } from '../shared/components/PageHeader'
import { ErrorState, Skeleton } from '../shared/components/States'
import { duration, integer, launchDate, signedPercent } from '../shared/format'
import { buttonClass } from '../shared/styles'
import type { BatchEstimate, ConfigSummary, InstanceList, Job } from '../shared/types'
import { GridFactors } from './GridFactors'
import { combinations, type GridSettings } from './gridSettings'

const W_LEVELS = [5, 10, 20, 40]
const STOP_LEVELS = [5, 10, 20, 40, 80]

/** Botón de opción que se puede marcar y desmarcar (varias a la vez). */
function Toggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`rounded-lg border px-2.5 py-1.5 text-sm font-medium ${active
        ? 'border-primary bg-surface-active text-primary' : 'border-line bg-surface text-body hover:text-heading'}`}>
      {children}
    </button>
  )
}

const listParam = (value: string | null) => (value ? value.split(',').filter(Boolean) : [])

/** Progreso del lote lanzado desde esta página (se sigue desde la lista de trabajos). */
function BatchProgress({ job }: { job: Job }) {
  const { refreshJobs } = useAppData()
  const { done = 0, total = job.progress.total ?? 0, remaining } = job.progress
  const fraction = total ? done / total : 0
  return (
    <section aria-live="polite" className="rounded-xl border border-line-soft bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-heading">
            {`${job.type === 'grid' ? 'Rejilla' : 'Comparación'} ${{ running: 'en curso', done: 'terminada', cancelled: 'detenida', failed: 'fallida' }[job.status]}`}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {job.type === 'grid' ? `base ${job.params.base} · ${Object.keys(job.params.factors ?? {}).length} factores` : job.params.configs?.join(', ')}
            {' · '}{job.params.instance_count} instancias × {job.params.seeds} semillas ·{' '}
            {job.params.workers} procesos
          </p>
        </div>
        <div className="flex gap-2">
          {job.status === 'running' && (
            <button type="button" className={buttonClass.secondary}
              onClick={() => postJson(`/api/jobs/${job.id}/cancel`).finally(refreshJobs)}>Detener</button>
          )}
          {job.status === 'done' && job.launch_id && (
            <Link to={`/lanzamientos/${job.launch_id}`} className={buttonClass.primary}>Ver los resultados</Link>
          )}
        </div>
      </div>
      {job.status === 'running' && (
        <div className="mt-3">
          <div className="h-2 overflow-hidden rounded-full bg-neutral-soft" role="progressbar" aria-valuemin={0}
            aria-valuemax={total} aria-valuenow={done} aria-label="Corridas terminadas">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${fraction * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {integer(done)} de {integer(total)} corridas ({Math.round(fraction * 100)} %)
            {remaining != null && done > 0 && <> · quedan unos {duration(remaining)}</>}
          </p>
        </div>
      )}
      {job.status === 'done' && job.result && (
        <p className="mt-2 text-sm text-body">
          {integer(job.result.completed)} corridas terminadas{job.result.failed ? `, ${job.result.failed} fallidas` : ''}.
          Se guardó como el lanzamiento {job.launch_id && launchDate(job.launch_id)}.
        </p>
      )}
      {job.status === 'failed' && <p className="mt-2 text-sm text-bad">{job.error}</p>}
    </section>
  )
}

export function ComparePage() {
  const { meta, jobs, refreshJobs } = useAppData()
  const [params, setParams] = useSearchParams()
  const configs = useApi<ConfigSummary[]>('/api/configs')
  const instances = useApi<InstanceList>('/api/instances')
  const selected = listParam(params.get('configs'))
  const [scope, setScope] = useState<'todas' | 'filtrar'>(params.get('w') || params.get('paradas') ? 'filtrar' : 'todas')
  const ws = listParam(params.get('w')).map(Number)
  const stops = listParam(params.get('paradas')).map(Number)
  const [seeds, setSeeds] = useState(Number(params.get('semillas') ?? (params.get('modo') === 'rejilla' ? 2 : 10)))
  const [workers, setWorkers] = useState(2)
  const [estimate, setEstimate] = useState<BatchEstimate | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const jobId = params.get('trabajo')
  const job = jobs.find((item) => item.id === jobId) ?? null
  const mode = params.get('modo') === 'rejilla' ? 'rejilla' : 'configuraciones'
  const [gridChoice, setGrid] = useState<Omit<GridSettings, 'base'> & { base?: string }>({ factors: {}, population: 100, maxIter: 50 })
  // Mientras no se elija otra, la base es la que indica la API (sus datos pueden llegar con la página ya abierta)
  const grid: GridSettings = { ...gridChoice, base: gridChoice.base ?? meta?.grid_base_config ?? 'config22' }
  const gridCombinations = combinations(grid.factors)

  const update = (key: string, values: (string | number)[]) => {
    const next = new URLSearchParams(params)
    if (values.length) next.set(key, values.join(','))
    else next.delete(key)
    next.delete('trabajo')
    setParams(next, { replace: true })
  }
  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value])

  const chosen = useMemo(() => {
    const all = instances.data?.instances ?? []
    if (scope === 'todas') return all.map((row) => row.name)
    return all.filter((row) => (!ws.length || ws.includes(row.w)) && (!stops.length || stops.includes(row.stops))).map((row) => row.name)
  }, [instances.data, scope, ws, stops])
  const everything = chosen.length === (instances.data?.instances.length ?? -1)
  const body = useMemo(() => ({ type: 'batch', configs: selected, instances: everything ? null : chosen, seeds, workers }),
    [selected, everything, chosen, seeds, workers])
  const gridBody = { type: 'grid', base: grid.base, factors: grid.factors, instances: everything ? null : chosen, seeds, workers,
    population: grid.population, max_iter: grid.maxIter }
  const valid = selected.length > 0 && chosen.length > 0 && seeds >= 1
  const gridRuns = gridCombinations * chosen.length * seeds
  const gridValid = gridCombinations > 0 && chosen.length > 0 && gridRuns <= 50000

  useEffect(() => {
    if (!valid) {
      setEstimate(null)
      return
    }
    let active = true
    const timer = setTimeout(() => {
      fetch('/api/jobs/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then((response) => (response.ok ? response.json() : null))
        .then((value) => active && setEstimate(value))
        .catch(() => active && setEstimate(null))
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [body, valid])

  // Procesos por defecto: la mitad de los núcleos, como mucho 4, para que el equipo siga usable
  const [workersTouched, setWorkersTouched] = useState(false)
  const cpus = estimate?.cpu_count ?? null
  const suggested = cpus ? Math.max(1, Math.min(4, Math.floor(cpus / 2))) : 2
  if (!workersTouched && workers !== suggested) setWorkers(suggested)

  const launch = () => {
    setSubmitting(true)
    setError(null)
    postJson<Job>('/api/jobs', mode === 'rejilla' ? gridBody : body)
      .then((created) => {
        refreshJobs()
        const next = new URLSearchParams(params)
        next.set('trabajo', created.id)
        setParams(next, { replace: true })
      })
      .catch((reason: ApiError) => setError(reason.message))
      .finally(() => setSubmitting(false))
  }

  const readOnly = meta?.read_only ?? false
  const running = job?.status === 'running'
  const evaluated = (configs.data ?? []).filter((item) => item.result)
  const others = (configs.data ?? []).filter((item) => !item.result)

  return (
    <>
      <PageHeader title="Comparar" objective="Ejecuta varias configuraciones, o todas las combinaciones de varios operadores, sobre las mismas instancias y semillas"
        context="Todas usan la misma semilla en cada instancia y corrida (comparación pareada). El resultado se guarda como un lanzamiento y se analiza en Lanzamientos." />
      <div className="mb-4">
        <Segmented label="Qué comparar" value={mode} onChange={(value) => {
          const next = new URLSearchParams(params)
          if (value === 'rejilla') next.set('modo', 'rejilla')
          else next.delete('modo')
          next.delete('trabajo')
          setParams(next, { replace: true })
          setSeeds(value === 'rejilla' ? 2 : 10)
        }} options={[{ value: 'configuraciones', label: 'Configuraciones' }, { value: 'rejilla', label: 'Rejilla de operadores' }]} />
      </div>
      {configs.loading || instances.loading ? <Skeleton className="h-96" /> : configs.error || instances.error ? (
        <ErrorState message={(configs.error ?? instances.error)!.message} onRetry={() => { configs.retry(); instances.retry() }} />
      ) : (
        <div className="space-y-4">
          {mode === 'rejilla' ? (
            <section className="rounded-xl border border-line-soft bg-surface p-4" aria-label="Rejilla">
              <h2 className="mb-3 text-sm font-semibold text-heading">
                1. Operadores <span className="font-normal text-muted">({integer(gridCombinations)} {gridCombinations === 1 ? 'combinación' : 'combinaciones'})</span>
              </h2>
              <GridFactors settings={grid} onChange={setGrid} configs={configs.data ?? []} />
            </section>
          ) : (
          <section className="rounded-xl border border-line-soft bg-surface p-4" aria-label="Configuraciones">
            <h2 className="text-sm font-semibold text-heading">1. Configuraciones <span className="font-normal text-muted">({selected.length} elegidas, hasta 8)</span></h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...evaluated, ...others].map((item) => {
                const active = selected.includes(item.name)
                return (
                  <label key={item.name} className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm ${active ? 'border-primary bg-surface-active' : 'border-line-soft hover:bg-surface-hover'}`}>
                    <input type="checkbox" className="mt-1" checked={active} disabled={!active && selected.length >= 8}
                      onChange={() => update('configs', toggle(selected, item.name).sort((a, b) => Number(a.slice(6)) - Number(b.slice(6))))} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-medium text-heading">
                        {item.name}{item.recommended && <Badge tone="primary">recomendada</Badge>}
                        <span className="ml-auto text-xs font-normal text-muted">{item.result ? `gap ${signedPercent(item.result.gap_mean)}` : 'sin evaluar'}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted" title={`${item.description.assignment} → ${item.description.search}`}>
                        {item.description.assignment} → {item.description.search}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </section>
          )}

          <section className="rounded-xl border border-line-soft bg-surface p-4" aria-label="Instancias y semillas">
            <h2 className="text-sm font-semibold text-heading">2. Instancias y semillas</h2>
            <div className="mt-3 flex flex-wrap items-end gap-4">
              <Segmented label="Instancias" value={scope} onChange={(value) => {
                setScope(value)
                if (value === 'todas') { update('w', []); update('paradas', []) }
              }} options={[{ value: 'todas', label: `Las ${instances.data?.instances.length ?? 120}` }, { value: 'filtrar', label: 'Filtrar' }]} />
              {scope === 'filtrar' && (
                <>
                  <div className="flex flex-col gap-1 text-xs font-medium text-muted">
                    Distancia a pie (w)
                    <div role="group" aria-label="Distancia a pie (w)" className="flex gap-1">{W_LEVELS.map((w) => <Toggle key={w} active={ws.includes(w)} onClick={() => update('w', toggle(ws, w))}>{w}</Toggle>)}</div>
                  </div>
                  <div className="flex flex-col gap-1 text-xs font-medium text-muted">
                    Paradas
                    <div role="group" aria-label="Paradas" className="flex gap-1">{STOP_LEVELS.map((n) => <Toggle key={n} active={stops.includes(n)} onClick={() => update('paradas', toggle(stops, n))}>{n}</Toggle>)}</div>
                  </div>
                </>
              )}
              <Field label="Semillas por instancia">
                <NumberInput min={1} max={30} value={seeds} onChange={setSeeds} />
              </Field>
              <Field label={`Procesos en paralelo${estimate?.cpu_count ? ` (de ${estimate.cpu_count} núcleos)` : ''}`}>
                <NumberInput min={1} max={estimate?.cpu_count ?? 64} value={workers} onChange={(value) => {
                  setWorkersTouched(true)
                  setWorkers(value)
                }} />
              </Field>
            </div>
            <p className="mt-2 text-xs text-muted">{chosen.length} instancias elegidas{scope === 'filtrar' && !ws.length && !stops.length ? ' (sin filtros: todas)' : ''}.</p>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Presupuesto">
            {mode === 'rejilla' ? (
              <>
                <KpiCard label="Corridas" value={integer(gridRuns)}
                  detail={`${integer(gridCombinations)} combinaciones × ${chosen.length} instancias × ${seeds} semillas`} />
                <KpiCard label="Tiempo estimado" value="—" detail={gridRuns > 50000 ? 'más de 50 000 corridas: reduce la rejilla' : 'depende del presupuesto de cada combinación'}
                  info="El tiempo de una rejilla depende mucho de los operadores y del presupuesto. Como referencia, la fase 2 de la calibración (168 combinaciones × 18 instancias × 5 semillas, población 200 × 100 generaciones) tardó unas 7 h 30 min con 14 procesos en croft." />
              </>
            ) : (
              <>
            <KpiCard label="Corridas" value={estimate ? integer(estimate.runs) : '—'}
              detail={`${selected.length} configuraciones × ${chosen.length} instancias × ${seeds} semillas`} />
            <KpiCard label="Tiempo estimado" value={estimate ? (estimate.seconds != null ? duration(estimate.seconds) : estimate.seconds_known != null ? `> ${duration(estimate.seconds_known)}` : 'desconocido') : '—'}
              detail={estimate && estimate.seconds == null && estimate.seconds_known == null ? 'ninguna configuración elegida se ha evaluado' : `con ${estimate?.workers ?? workers} procesos`}
              info="Suma del tiempo medio por instancia de cada configuración en su último lanzamiento de evaluación, dividida entre los procesos. Ese tiempo se midió en el equipo donde se ejecutó (puede ser otro más rápido o más lento), así que es orientativo. Las configuraciones sin evaluar no se pueden estimar." />
              </>
            )}
            <div className="flex items-end lg:col-span-2">
              <div className="w-full space-y-2">
                {error && <p role="alert" className="text-sm text-bad">{error}</p>}
                {readOnly && <p className="text-sm text-muted">La aplicación está en modo de solo lectura: no se pueden lanzar trabajos.</p>}
                <button type="button" className={`${buttonClass.primary} w-full justify-center py-3`} onClick={launch}
                  disabled={!(mode === 'rejilla' ? gridValid : valid) || submitting || running || readOnly}>
                  {submitting ? 'Lanzando…' : running ? 'Hay una comparación en curso'
                    : mode === 'rejilla' ? `Lanzar la rejilla (${integer(gridRuns)} corridas)` : `Lanzar ${estimate ? integer(estimate.runs) : ''} corridas`}
                </button>
              </div>
            </div>
          </section>

          {job && <BatchProgress job={job} />}
        </div>
      )}
    </>
  )
}
