import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useApi } from '../shared/api'
import { useAppData } from '../shared/appDataContext'
import { STATUS_LABELS } from '../shared/colors'
import { Segmented } from '../shared/components/Controls'
import { buttonClass } from '../shared/styles'
import { ChartFrame } from '../shared/components/ChartFrame'
import { DataTable, type Column } from '../shared/components/DataTable'
import { KpiCard } from '../shared/components/KpiCard'
import { PageHeader } from '../shared/components/PageHeader'
import { RouteMap } from '../shared/components/RouteMap'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { fixed, instanceShort, launchDate, signedPercent } from '../shared/format'
import { SOURCE_LABELS } from '../shared/labels'
import type { InstanceDetail, InstanceLaunchResult, RunDetail, RunPage } from '../shared/types'
import { GapDots } from './GapDots'

const REFERENCE_ROWS: { key: keyof InstanceDetail['references']; label: string; note?: string }[] = [
  { key: 'lower_bound', label: 'Cota inferior', note: 'Schittekat et al. (2013) y Kinable et al. (2014), generación de columnas' },
  { key: 'mip', label: 'Óptimo del MIP', note: 'CPLEX, 2 h; solo en las instancias pequeñas' },
  { key: 'grasp_vnd', label: 'GRASP+VND', note: 'Schittekat et al. (2013)' },
  { key: 'exact_2014', label: 'Método exacto', note: 'Kinable et al. (2014), hasta 1 h' },
  { key: 'pals_2020', label: 'PALS', note: 'Calvete et al. (2020)' },
  { key: 'hill_climbing_2020', label: 'Escalada', note: 'Pérez Pérez (2020)' },
  { key: 'hils_2025', label: 'HILS', note: 'da Costa e Silva et al. (2025), mejor de 10 corridas' },
  { key: 'hils_2025_bae', label: 'HILS, todos sus experimentos', note: 'da Costa e Silva et al. (2025)' },
  { key: 'grasp_ils_2026', label: 'GRASP-ILS', note: 'Nascimento Neto y Prata (2026)' },
  { key: 'eda_2016', label: 'EDA', note: 'Pérez-Rodríguez y Hernández-Aguirre (2016); no se usa como referencia' },
]

/** Mejor corrida de la configuración recomendada en su lanzamiento canónico, para dibujarla en el mapa. */
function useBestRun(launch: string | null | undefined, config: string, instance: string) {
  const runs = useApi<RunPage>(launch ? `/api/launches/${launch}/runs?config=${config}&instance=${instance}&limit=100` : null)
  const best = (runs.data?.rows ?? []).filter((row) => row.value != null && row.feasible)
    .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
  const detail = useApi<RunDetail>(best && launch ? `/api/launches/${launch}/runs/${config}/${instance}/${best.run}` : null)
  return { run: detail.data, loading: runs.loading || detail.loading, seeds: runs.data?.total ?? 0 }
}

export function InstancePage() {
  const { name = '' } = useParams()
  const navigate = useNavigate()
  const { meta } = useAppData()
  const config = meta?.recommended_config ?? 'config19'
  const { data, error, loading, retry } = useApi<InstanceDetail>(`/api/instances/${name}?results=true`)
  const best = useBestRun(meta?.canonical_launch, config, name)
  const [view, setView] = useState<'solucion' | 'instancia'>('solucion')
  const [students, setStudents] = useState(true)
  const [reach, setReach] = useState(false)
  const crumbs = [{ label: 'Instancias', to: '/instancias' }, { label: instanceShort(name) }]

  const own = useMemo(() => data?.results.find((row) => row.launch === meta?.canonical_launch && row.config === config),
    [data, meta, config])

  if (loading) return <><PageHeader title={instanceShort(name)} objective="Cargando…" crumbs={crumbs} /><Skeleton className="h-96" /></>
  if (error?.status === 404) {
    return (
      <>
        <PageHeader title="Instancia no encontrada" objective={error.message} crumbs={crumbs} />
        <EmptyState title="No existe esta instancia" action={<Link to="/instancias" className={buttonClass.primary}>Ver las instancias</Link>} />
      </>
    )
  }
  if (error || !data) return <ErrorState message={error?.message ?? 'Respuesta vacía.'} onRetry={retry} />

  const showSolution = view === 'solucion' && best.run
  const resultColumns: Column<InstanceLaunchResult>[] = [
    { key: 'config', header: 'Configuración', sort: (row) => Number(row.config.replace(/\D/g, '')), render: (row) => (
      <span className="font-medium text-heading">{row.config}</span>) },
    { key: 'launch', header: 'Lanzamiento', sort: (row) => row.launch, render: (row) => launchDate(row.launch) },
    { key: 'best', header: 'Mejor', numeric: true, sort: (row) => row.best, render: (row) => fixed(row.best) },
    { key: 'gap', header: 'Gap (mejor)', numeric: true, sort: (row) => row.gap, render: (row) => signedPercent(row.gap) },
    { key: 'gap_mean', header: 'Gap (media)', numeric: true, sort: (row) => row.gap_mean, render: (row) => signedPercent(row.gap_mean) },
    { key: 'runs', header: 'Semillas', numeric: true, render: (row) => row.runs },
    { key: 'time', header: 'Tiempo', numeric: true, sort: (row) => row.time, render: (row) => `${fixed(row.time, 1)} s` },
    { key: 'status', header: 'Estado', render: (row) => STATUS_LABELS[row.status] },
  ]

  return (
    <>
      <PageHeader title={`Instancia ${instanceShort(name)}`} crumbs={crumbs}
        objective={`${data.stops.length} paradas, ${data.students.length} estudiantes, autobuses de ${data.capacity} plazas y hasta ${fixed(data.walk_distance, 0)} de distancia a pie`}
        context={<span className="font-mono">{name}</span>}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={`/resolver?instancia=${name}&config=${config}`} className={buttonClass.primary}>Resolver con {config}</Link>
            {meta?.canonical_launch && (
              <Link to={`/lanzamientos/${meta.canonical_launch}?tab=corridas&instancia=${name}`} className={buttonClass.secondary}>Ver sus corridas</Link>
            )}
          </div>
        } />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Mejor valor conocido" value={fixed(data.best_known)}
            detail={<>{data.optimal ? 'óptimo probado' : 'no se sabe si es óptimo'}{data.best_known_source && <> · {SOURCE_LABELS[data.best_known_source] ?? data.best_known_source}</>}</>} />
          <KpiCard label={`Nuestro mejor (${config})`} value={fixed(own?.best)}
            detail={own ? <>mejor de {own.runs} semillas · media {fixed(own.mean)}</> : 'sin resultados en el lanzamiento del Panorama'} />
          <KpiCard label="Gap sobre el mejor conocido" value={signedPercent(own?.gap)}
            detail={own ? STATUS_LABELS[own.status] : undefined} />
          <KpiCard label="Flota" value={<>{data.fleet} <span className="text-base font-medium text-muted">autobuses</span></>}
            detail={`como mucho; ${data.capacity} plazas cada uno`}
            info="Número máximo de autobuses (restricción dura). Cada ruta sale de la escuela y vuelve a ella." />
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <ChartFrame className="lg:col-span-3" title={showSolution ? `Mejor solución de ${config}` : 'La instancia'}
            description={showSolution ? `Distancia ${fixed(best.run!.value)} · ${best.run!.routes.length} rutas · ★ escuela` : '★ escuela · círculos: paradas · puntos: estudiantes'}
            info="El alcance a pie dibuja, alrededor de cada parada, el círculo de radio w: un estudiante solo puede asignarse a una parada a esa distancia o menos.">
            <div className="mb-3 flex flex-wrap items-end gap-3">
              <Segmented label="Mostrar" value={view} onChange={setView} options={[
                { value: 'solucion', label: 'Mejor solución' }, { value: 'instancia', label: 'Solo la instancia' }]} />
              <label className="flex items-center gap-2 pb-1.5 text-sm text-body">
                <input type="checkbox" checked={students} onChange={(event) => setStudents(event.target.checked)} /> Estudiantes
              </label>
              <label className="flex items-center gap-2 pb-1.5 text-sm text-body">
                <input type="checkbox" checked={reach} onChange={(event) => setReach(event.target.checked)} /> Alcance a pie
              </label>
            </div>
            {view === 'solucion' && best.loading ? <Skeleton className="h-96" /> : (
              <RouteMap instance={data} showStudents={students} walkRadius={reach ? data.walk_distance : undefined}
                routes={showSolution ? best.run!.routes : []} loads={showSolution ? best.run!.loads : {}} />
            )}
            {view === 'solucion' && !best.loading && !best.run && (
              <p className="mt-2 text-xs text-muted">No hay corridas de {config} en esta instancia; se muestra solo la instancia.</p>
            )}
          </ChartFrame>
          <section className="rounded-xl border border-line-soft bg-surface p-4 lg:col-span-2" aria-label="Referencias publicadas">
            <h2 className="text-sm font-semibold text-heading">Referencias publicadas</h2>
            <p className="mb-3 mt-0.5 text-xs text-muted">Distancia total de cada trabajo en esta instancia (menos es mejor).</p>
            <dl className="divide-y divide-line-soft text-sm">
              {REFERENCE_ROWS.map((row) => (
                <div key={row.key} className="flex items-baseline justify-between gap-3 py-2">
                  <dt>
                    <span className="font-medium text-heading">{row.label}</span>
                    {row.note && <span className="block text-xs text-muted">{row.note}</span>}
                  </dt>
                  <dd className="tabular font-medium text-heading">{fixed(data.references[row.key])}</dd>
                </div>
              ))}
              {own && (
                <div className="flex items-baseline justify-between gap-3 py-2">
                  <dt><span className="font-medium text-primary">Nuestro mejor ({config})</span></dt>
                  <dd className="tabular font-semibold text-primary">{fixed(own.best)}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        <ChartFrame title="Gap en cada lanzamiento" description="Un punto por configuración y lanzamiento (mejor de las semillas); pulsa uno para abrir el lanzamiento."
          table={<DataTable rows={data.results} columns={resultColumns} rowKey={(row) => `${row.launch}-${row.config}`}
            onRowClick={(row) => navigate(`/lanzamientos/${row.launch}?tab=instancias`)} />}>
          {data.results.length ? <GapDots results={data.results} highlight={meta?.canonical_launch ?? null}
            onSelect={(row) => navigate(`/lanzamientos/${row.launch}?tab=instancias`)} />
            : <p className="py-6 text-center text-sm text-muted">Esta instancia no aparece en ningún lanzamiento de evaluación.</p>}
        </ChartFrame>
      </div>
    </>
  )
}
