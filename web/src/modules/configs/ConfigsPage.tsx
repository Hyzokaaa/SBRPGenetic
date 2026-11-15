import { useNavigate } from 'react-router'
import { useApi } from '../shared/api'
import { Badge, FilterBar, Segmented } from '../shared/components/Controls'
import { DataTable, type Column } from '../shared/components/DataTable'
import { PageHeader } from '../shared/components/PageHeader'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, signedPercent } from '../shared/format'
import type { ConfigSummary } from '../shared/types'
import { useQueryParam, useSortParam } from '../shared/useQueryParam'

/** Descripción en una línea: reparto → algoritmo → mejora de la asignación. */
export function ConfigFlow({ config }: { config: ConfigSummary }) {
  const { description } = config
  return (
    <span className="text-xs leading-relaxed text-body">
      {description.assignment} <span className="text-subtle">→</span> {description.search}
      {description.improvement && <> <span className="text-subtle">→</span> {description.improvement}</>}
    </span>
  )
}

export function ConfigsPage() {
  const navigate = useNavigate()
  const { data, error, loading, retry } = useApi<ConfigSummary[]>('/api/configs')
  const [shown, setShown] = useQueryParam('mostrar', 'evaluadas')
  const [sort, setSort] = useSortParam('gap')
  const all = data ?? []
  const rows = shown === 'todas' ? all : all.filter((row) => row.result)

  const columns: Column<ConfigSummary>[] = [
    { key: 'name', header: 'Configuración', sort: (row) => row.number, render: (row) => (
      <span className="flex items-center gap-1.5 font-medium text-heading">
        {row.name}{row.recommended && <Badge tone="primary">recomendada</Badge>}
      </span>) },
    { key: 'flow', header: 'Qué hace', render: (row) => <ConfigFlow config={row} /> },
    { key: 'budget', header: 'Presupuesto', render: (row) => <span className="text-xs">{row.description.budget}</span> },
    { key: 'gap', header: 'Gap medio', numeric: true, sort: (row) => row.result?.gap_mean, render: (row) => (
      row.result ? signedPercent(row.result.gap_mean) : <span className="text-subtle">sin evaluar</span>) },
    { key: 'reach', header: 'Iguala o mejora', numeric: true, sort: (row) => row.result?.reach_best_known,
      render: (row) => (row.result ? `${row.result.reach_best_known} de ${row.result.instances}` : '—') },
    { key: 'optimal', header: 'Óptimos', numeric: true, sort: (row) => row.result?.optimal_reached,
      render: (row) => (row.result ? `${row.result.optimal_reached} de ${row.result.optimal_total}` : '—') },
    { key: 'time', header: 'Tiempo por corrida', numeric: true, sort: (row) => row.result?.time_mean,
      render: (row) => (row.result ? `${fixed(row.result.time_mean, 1)} s` : '—') },
  ]

  return (
    <>
      <PageHeader title="Configuraciones" objective="Qué hace cada configuración y qué tal funciona en las instancias de referencia"
        context="Resultados del lanzamiento de evaluación más reciente de cada una (mejor de las semillas por instancia). Pulsa una fila para ver su ficha." />
      {loading ? <Skeleton className="h-96" /> : error ? <ErrorState message={error.message} onRetry={retry} /> : (
        <>
          <FilterBar>
            <Segmented label="Mostrar" value={shown} onChange={setShown} options={[
              { value: 'evaluadas', label: 'Evaluadas', count: all.filter((row) => row.result).length },
              { value: 'todas', label: 'Todas', count: all.length },
            ]} />
          </FilterBar>
          <DataTable rows={rows} columns={columns} rowKey={(row) => row.name} sort={sort} onSortChange={setSort}
            onRowClick={(row) => navigate(`/configuraciones/${row.name}`)} caption="Configuraciones" />
          {shown !== 'todas' && all.length > rows.length && (
            <p className="mt-2 text-xs text-muted">
              {all.length - rows.length} configuraciones más no tienen ningún lanzamiento de evaluación; se ven en «Todas».
            </p>
          )}
        </>
      )}
    </>
  )
}
