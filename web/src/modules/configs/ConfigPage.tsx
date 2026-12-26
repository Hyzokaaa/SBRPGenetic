import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useApi } from '../shared/api'
import { useLabels } from '../shared/appDataContext'
import { Badge } from '../shared/components/Controls'
import { buttonClass } from '../shared/styles'
import { DataTable, type Column } from '../shared/components/DataTable'
import { PageHeader } from '../shared/components/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { fixed, launchDate, signedPercent } from '../shared/format'
import { operatorLabel } from '../shared/labels'
import type { ConfigDetail } from '../shared/types'

const PARAMETER_LABELS: Record<string, string> = {
  instance_path: 'Instancia (la elige quien ejecuta)', problem: 'Problema', distance_operator: 'Distancia',
  initial_construction_operator: 'Construcción inicial', algorithm: 'Algoritmo',
  initial_population_size: 'Tamaño de la población', max_iter: 'Generaciones',
  max_stagnation_iter: 'Parada por estancamiento (generaciones sin mejora)', stop_assign_strategy: 'Reparto',
  stop_assign_portfolio: 'Portafolio de repartos', route_generator_strategy: 'Rutas iniciales',
  selection_operator: 'Selección', tournament_size: 'Tamaño del torneo', number_of_selected_solutions: 'Padres por cruce',
  crossover_operator: 'Cruce', crossover_rate: 'Probabilidad de cruce', repair_operator: 'Reparación',
  mutation_operator: 'Mutación', mutation_rate: 'Probabilidad de mutación', replacement_operator: 'Reemplazo',
  route_improvement_operator: 'Búsqueda local de cada hijo', feasibility: 'Factibilidad',
  diversity_operator: 'Diversidad', elitism_size: 'Élite (mejores que pasan sin cambios)', objective_max: 'Maximizar',
  assignment_improvement_operator: 'Mejora de la asignación', assignment_rounds: 'Rondas de mejora de la asignación',
}

/** Valor de un parámetro de la configuración en lenguaje claro (operadores con su nombre legible). */
function useValueText() {
  const labels = useLabels()
  const text = (value: unknown): string => {
    if (value === undefined || value === null) return 'no definido'
    if (Array.isArray(value)) return value.map(text).join(' · ')
    if (typeof value === 'object') {
      const spec = value as { name?: string; params?: Record<string, unknown> }
      if (!spec.name) return JSON.stringify(value)
      const params = Object.entries(spec.params ?? {}).filter(([, item]) => typeof item !== 'object')
        .map(([key, item]) => `${key}=${item}`).join(', ')
      return operatorLabel(params ? `${spec.name}(${params})` : spec.name, labels)
    }
    if (typeof value === 'string' && /^[A-Z_]+$/.test(value)) return operatorLabel(value, labels)
    if (typeof value === 'boolean') return value ? 'sí' : 'no'
    return String(value)
  }
  return text
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <li className="relative rounded-xl border border-line-soft bg-surface p-4">
      <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-active text-primary">{number}</span>
        {title}
      </div>
      <div className="text-sm text-heading">{children}</div>
    </li>
  )
}

export function ConfigPage() {
  const { name = '' } = useParams()
  const navigate = useNavigate()
  const text = useValueText()
  const { data, error, loading, retry } = useApi<ConfigDetail>(`/api/configs/${name}`)
  const crumbs = [{ label: 'Configuraciones', to: '/configuraciones' }, { label: name }]

  if (loading) return <><PageHeader title={name} objective="Cargando…" crumbs={crumbs} /><Skeleton className="h-96" /></>
  if (error?.status === 404) {
    return (
      <>
        <PageHeader title="Configuración no encontrada" objective={error.message} crumbs={crumbs} />
        <EmptyState title="No existe esta configuración" action={<Link to="/configuraciones" className={buttonClass.primary}>Ver las configuraciones</Link>} />
      </>
    )
  }
  if (error || !data) return <ErrorState message={error?.message ?? 'Respuesta vacía.'} onRetry={retry} />

  const { description } = data
  const json = data.json as Record<string, unknown>
  const hybrid = data.algorithm === 'HYBRID_GA'
  const resultColumns: Column<ConfigDetail['results'][number]>[] = [
    { key: 'launch', header: 'Lanzamiento', sort: (row) => row.launch, render: (row) => <span className="font-medium text-heading">{launchDate(row.launch)}</span> },
    { key: 'size', header: 'Instancias × semillas', numeric: true, render: (row) => `${row.instances} × ${row.seeds}` },
    { key: 'gap', header: 'Gap medio', numeric: true, sort: (row) => row.gap_mean, render: (row) => signedPercent(row.gap_mean) },
    { key: 'median', header: 'Mediana', numeric: true, render: (row) => signedPercent(row.gap_median) },
    { key: 'reach', header: 'Iguala o mejora', numeric: true, render: (row) => `${row.reach_best_known} de ${row.instances}` },
    { key: 'optimal', header: 'Óptimos', numeric: true, render: (row) => `${row.optimal_reached} de ${row.optimal_total}` },
    { key: 'time', header: 'Tiempo por corrida', numeric: true, render: (row) => `${fixed(row.time_mean, 1)} s` },
  ]

  return (
    <>
      <PageHeader title={data.name} crumbs={crumbs}
        objective={data.recommended ? 'La configuración recomendada: la mejor validada en las 120 instancias' : `Configuración ${hybrid ? 'del algoritmo genético híbrido' : data.algorithm === 'GA' ? 'del algoritmo genético' : `de ${description.search.toLowerCase()}`}`}
        context={data.recommended ? <Badge tone="primary">recomendada</Badge> : undefined}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={`/resolver?config=${data.name}`} className={buttonClass.primary}>Resolver con ella</Link>
            <Link to={`/comparar?configs=${data.recommended ? data.name : [data.name, data.base].sort((x, y) => Number(x.slice(6)) - Number(y.slice(6))).join(',')}`}
              className={buttonClass.secondary}>{data.recommended ? 'Comparar con…' : `Comparar con ${data.base}`}</Link>
            {data.results[0] && <Link to={`/lanzamientos/${data.results[0].launch}`} className={buttonClass.secondary}>Ver su lanzamiento</Link>}
          </div>
        } />

      <div className="space-y-6">
        <section aria-label="Cómo funciona">
          <h2 className="mb-2 text-sm font-semibold text-heading">Cómo resuelve una instancia</h2>
          <ol className="grid gap-3 md:grid-cols-3">
            <Step number={1} title="Reparto de estudiantes entre paradas">
              {description.portfolio.length ? (
                <>
                  <p>{hybrid
                    ? `Mezcla en la población inicial ${description.portfolio.length} repartos:`
                    : `Prueba ${description.portfolio.length} repartos y se queda con la mejor solución:`}</p>
                  <ul className="mt-1 list-disc pl-5 text-body">{description.portfolio.map((item) => <li key={item}>{item}</li>)}</ul>
                </>
              ) : <p>{description.assignment}</p>}
            </Step>
            <Step number={2} title={hybrid ? 'Algoritmo genético híbrido (paradas, rutas y asignación)'
              : data.algorithm === 'GA' ? 'Algoritmo genético (rutas)' : 'Búsqueda de rutas'}>
              <p>{description.search}</p>
              <p className="mt-1 text-xs text-muted">{description.budget}</p>
            </Step>
            <Step number={3} title="Mejora de la asignación">
              {description.improvement
                ? <><p>{description.improvement}</p><p className="mt-1 text-xs text-muted">
                  Tras cada ejecución cierra o sustituye paradas y vuelve a optimizar las rutas
                  {json.assignment_rounds ? ` (${String(json.assignment_rounds)} ${json.assignment_rounds === 1 ? 'ronda' : 'rondas'})` : ''}.</p></>
                : <p className="text-muted">{json.feasibility === 'flow'
                  ? 'No hace falta: la asignación se decide a la vez que las rutas.'
                  : 'Ninguna: la asignación queda fija.'}</p>}
            </Step>
          </ol>
        </section>

        {!data.recommended && (
          <section aria-label={`Diferencias con ${data.base}`}>
            <h2 className="mb-2 text-sm font-semibold text-heading">Diferencias con {data.base} (recomendada)</h2>
            {data.differences.length === 0 ? <p className="text-sm text-muted">Ninguna: los parámetros son los mismos.</p> : (
              <DataTable rows={data.differences} rowKey={(row) => row.key} columns={[
                { key: 'key', header: 'Parámetro', render: (row) => <span className="font-medium text-heading" title={row.key}>{PARAMETER_LABELS[row.key] ?? row.key}</span> },
                { key: 'value', header: data.name, render: (row) => text(row.value) },
                { key: 'base', header: data.base, render: (row) => <span className="text-muted">{text(row.base)}</span> },
              ]} />
            )}
          </section>
        )}

        <section aria-label="Resultados">
          <h2 className="mb-2 text-sm font-semibold text-heading">Resultados en los lanzamientos de evaluación</h2>
          {data.results.length === 0 ? (
            <EmptyState title="Aún no se ha evaluado">
              Ejecútala sobre las instancias de referencia con <code>python app/main.py --configs {data.number} --runs 10</code>.
            </EmptyState>
          ) : (
            <DataTable rows={data.results} columns={resultColumns} rowKey={(row) => row.launch}
              onRowClick={(row) => navigate(`/lanzamientos/${row.launch}`)} />
          )}
        </section>

        <section aria-label="Parámetros">
          <h2 className="mb-2 text-sm font-semibold text-heading">Todos los parámetros</h2>
          <div className="overflow-hidden rounded-xl border border-line-soft bg-surface">
            <dl className="divide-y divide-line-soft text-sm">
              {Object.entries(json).filter(([key]) => key !== 'instance_path').map(([key, value]) => (
                <div key={key} className="grid gap-1 px-4 py-2 sm:grid-cols-[16rem_1fr]">
                  <dt className="text-muted" title={key}>{PARAMETER_LABELS[key] ?? key}</dt>
                  <dd className="text-heading">{text(value)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-medium text-primary">Ver el JSON ({data.name}.json)</summary>
            <pre className="mt-2 max-h-96 overflow-auto rounded-xl border border-line-soft bg-surface p-4 text-xs text-body">
              {JSON.stringify(json, null, 2)}
            </pre>
          </details>
        </section>
      </div>
    </>
  )
}
