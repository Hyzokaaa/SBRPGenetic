import { useNavigate } from 'react-router'
import { useApi } from '../shared/api'
import { useAppData } from '../shared/appDataContext'
import { Badge, FilterBar, Segmented } from '../shared/components/Controls'
import { DataTable, type Column } from '../shared/components/DataTable'
import { PageHeader } from '../shared/components/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { integer, launchDate, percent } from '../shared/format'
import type { LaunchInfo } from '../shared/types'
import { useQueryParam } from '../shared/useQueryParam'
import { launchKind } from './launchLabels'

type Filter = 'todos' | 'evaluacion' | 'rejilla' | 'resolver'

const matches: Record<Filter, (launch: LaunchInfo) => boolean> = {
  todos: () => true,
  evaluacion: (launch) => launch.type === 'batch',
  rejilla: (launch) => launch.type === 'grid',
  resolver: (launch) => launch.type === 'solve',
}

export function LaunchesPage() {
  const navigate = useNavigate()
  const { meta } = useAppData()
  const { data, error, loading, retry } = useApi<LaunchInfo[]>('/api/launches')
  const [filter, setFilter] = useQueryParam('tipo', 'todos')
  const launches = data ?? []
  const active = (filter in matches ? filter : 'todos') as Filter
  const rows = launches.filter(matches[active])

  const columns: Column<LaunchInfo>[] = [
    { key: 'date', header: 'Fecha', sort: (row) => row.id, render: (row) => (
      <span className="font-medium text-heading">{launchDate(row.id)}</span>) },
    { key: 'type', header: 'Tipo', sort: (row) => launchKind(row), render: (row) => (
      <span className="flex flex-wrap items-center gap-1.5">
        {launchKind(row)}
        {row.id === meta?.canonical_launch && <Badge tone="primary">Panorama</Badge>}
      </span>) },
    { key: 'configs', header: 'Configuraciones', render: (row) => row.type === 'grid'
      ? <span className="text-muted">{integer(row.config_count)} combinaciones</span>
      : row.configs.join(', ') + (row.config_count > row.configs.length ? '…' : '') },
    { key: 'size', header: 'Instancias × semillas', numeric: true, sort: (row) => row.runs,
      render: (row) => `${row.instances} × ${row.seeds}` },
    { key: 'runs', header: 'Corridas', numeric: true, sort: (row) => row.runs, render: (row) => integer(row.runs) },
    { key: 'feasible', header: 'Factibles', numeric: true, sort: (row) => row.feasible,
      render: (row) => <span className={row.feasible != null && row.feasible < 1 ? 'font-medium text-bad' : ''}>{percent(row.feasible, 0)}</span> },
    { key: 'source', header: 'Origen', render: (row) => (row.source === 'web' ? 'Interfaz' : 'Consola') },
    { key: 'report', header: 'Informe', render: (row) => (row.report.length ? <Badge tone="good">Disponible</Badge> : <span className="text-subtle">—</span>) },
  ]

  return (
    <>
      <PageHeader title="Lanzamientos" objective="Cada ejecución guardada en results/: ábrela para ver sus resultados, sus corridas y su informe" />
      {loading ? <Skeleton className="h-96" /> : error ? <ErrorState message={error.message} onRetry={retry} /> : launches.length === 0 ? (
        <EmptyState title="Aún no hay lanzamientos">
          Se crean al ejecutar <code>python app/main.py</code>, una rejilla con <code>app/grid.py</code> o al resolver una instancia desde la interfaz.
        </EmptyState>
      ) : (
        <>
          <FilterBar>
            <Segmented label="Tipo" value={active} onChange={setFilter} options={[
              { value: 'todos', label: 'Todos', count: launches.length },
              { value: 'evaluacion', label: 'Evaluaciones y comparaciones', count: launches.filter(matches.evaluacion).length },
              { value: 'rejilla', label: 'Rejillas', count: launches.filter(matches.rejilla).length },
              { value: 'resolver', label: 'Resolver', count: launches.filter(matches.resolver).length },
            ]} />
          </FilterBar>
          <DataTable rows={rows} columns={columns} rowKey={(row) => row.id} onRowClick={(row) => navigate(`/lanzamientos/${row.id}`)}
            defaultSort={{ key: 'date', descending: true }} empty="Ningún lanzamiento de este tipo." caption="Lanzamientos guardados" />
        </>
      )}
    </>
  )
}
