import { useNavigate } from 'react-router'
import { useApi } from '../shared/api'
import { FilterBar, Segmented } from '../shared/components/Controls'
import { DataTable, type Column } from '../shared/components/DataTable'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, instanceShort, signedPercent } from '../shared/format'
import type { ComparisonInstance, LaunchComparison } from '../shared/types'
import { useQueryParam, useSortParam } from '../shared/useQueryParam'

/** Por instancia, el mejor valor y el gap de cada configuración del lanzamiento. */
export function LaunchInstances({ launchId }: { launchId: string }) {
  const navigate = useNavigate()
  const { data, error, loading, retry } = useApi<LaunchComparison>(`/api/launches/${launchId}/comparison`)
  const [w, setW] = useQueryParam('w', 'todas')
  const [sort, setSort] = useSortParam('number')
  if (loading) return <Skeleton className="h-96" />
  if (error || !data) return <ErrorState message={error?.message ?? 'Respuesta vacía.'} onRetry={retry} />

  const single = data.configs.length === 1
  const levels = [...new Set(data.instances.map((item) => item.w))].sort((a, b) => a - b)
  const rows = data.instances.filter((item) => w === 'todas' || String(item.w) === w)
  const gapCell = (gap: number | null | undefined) => (
    <span className={gap != null && gap < -0.0005 ? 'font-semibold text-good' : ''}>{signedPercent(gap)}</span>
  )
  const columns: Column<ComparisonInstance>[] = [
    { key: 'number', header: 'Instancia', sort: (row) => row.number,
      render: (row) => <span className="font-medium text-heading">{instanceShort(row.name)}</span> },
    { key: 'size', header: 'Paradas · estudiantes · w', sort: (row) => row.students,
      render: (row) => `${row.stops} · ${row.students} · ${row.w}` },
    { key: 'known', header: 'Mejor conocido', numeric: true, sort: (row) => row.best_known, render: (row) => (
      <>{fixed(row.best_known)}{row.optimal && <span title="Óptimo probado" className="ml-1 text-good">✓</span>}</>) },
  ]
  if (single) {
    const config = data.configs[0]
    columns.push(
      { key: 'best', header: 'Nuestro mejor', numeric: true, sort: (row) => row.results[config]?.best,
        render: (row) => fixed(row.results[config]?.best) },
      { key: 'mean', header: 'Media de las semillas', numeric: true, sort: (row) => row.results[config]?.mean,
        render: (row) => fixed(row.results[config]?.mean) },
      { key: 'gap', header: 'Gap', numeric: true, sort: (row) => row.results[config]?.gap,
        render: (row) => gapCell(row.results[config]?.gap) },
    )
  } else {
    for (const config of data.configs) {
      columns.push({ key: `gap:${config}`, header: `Gap ${config}`, numeric: true, sort: (row) => row.results[config]?.gap,
        render: (row) => gapCell(row.results[config]?.gap) })
    }
  }

  return (
    <>
      <FilterBar>
        <Segmented label="Distancia a pie (w)" value={w} onChange={setW}
          options={[{ value: 'todas', label: 'Todas' }, ...levels.map((level) => ({ value: String(level), label: String(level) }))]} />
        <p className="pb-2 text-xs text-muted">
          {rows.length} instancias · gap del mejor resultado de las semillas · en verde, nuevos mejores conocidos · pulsa una fila para abrir la instancia
        </p>
      </FilterBar>
      <DataTable rows={rows} columns={columns} rowKey={(row) => row.name} sort={sort} onSortChange={setSort}
        onRowClick={(row) => navigate(`/instancias/${row.name}`)} />
    </>
  )
}
