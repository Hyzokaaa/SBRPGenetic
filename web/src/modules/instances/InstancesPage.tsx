import { Link, useNavigate } from 'react-router'
import { useApi } from '../shared/api'
import { STATUS_LABELS } from '../shared/colors'
import { Field, FilterBar, Segmented } from '../shared/components/Controls'
import { fieldClass } from '../shared/styles'
import { DataTable, type Column } from '../shared/components/DataTable'
import { PageHeader } from '../shared/components/PageHeader'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, instanceShort, launchDate, signedPercent } from '../shared/format'
import type { ConfigSummary, InstanceList, InstanceRow, InstanceStatus } from '../shared/types'
import { SOURCE_LABELS } from '../shared/labels'
import { useQueryParam, useSortParam } from '../shared/useQueryParam'

const STATUS_TONE: Record<InstanceStatus, string> = {
  optimal: 'text-good', new_best: 'font-semibold text-good', best_known: 'text-good', above: 'text-body', unknown: 'text-subtle',
}

type StatusFilter = 'todas' | 'mejor' | 'encima' | 'nuevos'
const statusMatches: Record<StatusFilter, (row: InstanceRow) => boolean> = {
  todas: () => true,
  mejor: (row) => ['optimal', 'best_known', 'new_best'].includes(row.status),
  nuevos: (row) => row.status === 'new_best',
  encima: (row) => row.status === 'above',
}

export function InstancesPage() {
  const navigate = useNavigate()
  const [config, setConfig] = useQueryParam('config')
  const [w, setW] = useQueryParam('w', 'todas')
  const [status, setStatus] = useQueryParam('estado', 'todas')
  const [search, setSearch] = useQueryParam('buscar')
  const [sort, setSort] = useSortParam('number')
  const data = useApi<InstanceList>(`/api/instances${config ? `?config=${config}` : ''}`)
  const configs = useApi<ConfigSummary[]>('/api/configs')
  const evaluated = (configs.data ?? []).filter((item) => item.result)

  const all = data.data?.instances ?? []
  const filter = (status in statusMatches ? status : 'todas') as StatusFilter
  const rows = all.filter((row) => (w === 'todas' || String(row.w) === w) && statusMatches[filter](row)
    && (!search || row.name.toLowerCase().includes(search.toLowerCase())))
  const levels = [...new Set(all.map((row) => row.w))].sort((a, b) => a - b)

  const columns: Column<InstanceRow>[] = [
    { key: 'number', header: 'Instancia', sort: (row) => row.number, render: (row) => (
      <span className="font-medium text-heading" title={row.name}>{instanceShort(row.name)}</span>) },
    { key: 'stops', header: 'Paradas', numeric: true, sort: (row) => row.stops, render: (row) => row.stops },
    { key: 'students', header: 'Estudiantes', numeric: true, sort: (row) => row.students, render: (row) => row.students },
    { key: 'capacity', header: 'Capacidad', numeric: true, sort: (row) => row.capacity, render: (row) => row.capacity },
    { key: 'w', header: 'w', numeric: true, sort: (row) => row.w, render: (row) => row.w },
    { key: 'known', header: 'Mejor conocido', numeric: true, sort: (row) => row.best_known, render: (row) => (
      <span title={row.source ? `Fuente: ${SOURCE_LABELS[row.source] ?? row.source}` : undefined}>
        {fixed(row.best_known)}{row.optimal && <span className="ml-1 text-good" aria-label="óptimo probado">✓</span>}
      </span>) },
    { key: 'best', header: 'Nuestro mejor', numeric: true, sort: (row) => row.best, render: (row) => fixed(row.best) },
    { key: 'gap', header: 'Gap', numeric: true, sort: (row) => row.gap, render: (row) => signedPercent(row.gap) },
    { key: 'status', header: 'Estado', sort: (row) => row.status, render: (row) => (
      <span className={STATUS_TONE[row.status]}>{STATUS_LABELS[row.status]}</span>) },
  ]

  const current = data.data?.config ?? config
  return (
    <>
      <PageHeader title="Instancias" objective="Las 120 instancias de Schittekat et al. (2013) y cómo nos va en cada una"
        context={data.data && (
          data.data.launch
            ? <>Resultados de {current} en el lanzamiento{' '}
              <Link to={`/lanzamientos/${data.data.launch}`} className="font-medium text-primary hover:underline">{launchDate(data.data.launch)}</Link>
              {' '}(mejor de las semillas) · ✓ óptimo probado · pulsa una fila para ver la instancia</>
            : <>{current} aún no tiene un lanzamiento con resultados.</>
        )} />
      <FilterBar>
        <Field label="Resultados de">
          <select className={fieldClass} value={current} onChange={(event) => setConfig(event.target.value)}>
            {evaluated.length === 0 && <option value={current}>{current}</option>}
            {evaluated.map((item) => <option key={item.name} value={item.name}>{item.name}{item.recommended ? ' · recomendada' : ''}</option>)}
          </select>
        </Field>
        <Segmented label="Distancia a pie (w)" value={w} onChange={setW}
          options={[{ value: 'todas', label: 'Todas' }, ...levels.map((level) => ({ value: String(level), label: String(level) }))]} />
        <Segmented label="Estado" value={filter} onChange={setStatus} options={[
          { value: 'todas', label: 'Todas', count: all.length },
          { value: 'mejor', label: 'Igualan o mejoran', count: all.filter(statusMatches.mejor).length },
          { value: 'nuevos', label: 'Nuevos mejores', count: all.filter(statusMatches.nuevos).length },
          { value: 'encima', label: 'Por encima', count: all.filter(statusMatches.encima).length },
        ]} />
        <Field label="Buscar">
          <input type="search" className={`${fieldClass} w-40`} placeholder="inst54" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </Field>
      </FilterBar>
      {data.loading && !data.data ? <Skeleton className="h-[32rem]" /> : data.error ? <ErrorState message={data.error.message} onRetry={data.retry} /> : (
        <>
          <DataTable rows={rows} columns={columns} rowKey={(row) => row.name} sort={sort} onSortChange={setSort}
            onRowClick={(row) => navigate(`/instancias/${row.name}`)} empty="Ninguna instancia con estos filtros." caption="Instancias" />
          <p className="mt-2 text-xs text-muted">{rows.length} de {all.length} instancias</p>
        </>
      )}
    </>
  )
}
