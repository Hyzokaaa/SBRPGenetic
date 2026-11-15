import { useNavigate } from 'react-router'
import { useApi } from '../shared/api'
import { useLabels } from '../shared/appDataContext'
import { Field, FilterBar, Pagination } from '../shared/components/Controls'
import { fieldClass } from '../shared/styles'
import { DataTable, type Column } from '../shared/components/DataTable'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, instanceShort, signedPercent } from '../shared/format'
import { operatorLabel } from '../shared/labels'
import type { LaunchComparison, LaunchDetail, RunPage, RunRow } from '../shared/types'
import { useQueryParam } from '../shared/useQueryParam'

const LIMIT = 50

/** Corridas del lanzamiento, filtrables por configuración e instancia; cada una abre su solución guardada. */
export function LaunchRuns({ detail }: { detail: LaunchDetail }) {
  const navigate = useNavigate()
  const labels = useLabels()
  const [config, setConfig] = useQueryParam('config')
  const [instance, setInstance] = useQueryParam('instancia')
  const [page, setPage] = useQueryParam('pagina', '0')
  const offset = Number(page) || 0
  const query = new URLSearchParams({ offset: String(offset), limit: String(LIMIT) })
  if (config) query.set('config', config)
  if (instance) query.set('instance', instance)
  const runs = useApi<RunPage>(`/api/launches/${detail.id}/runs?${query}`)
  // Instancias del lanzamiento para el filtro (las rejillas tienen pocas; se obtienen de la comparación)
  const comparison = useApi<LaunchComparison>(detail.type === 'solve' ? null : `/api/launches/${detail.id}/comparison`)
  const instances = comparison.data?.instances.map((item) => item.name) ?? []
  const grid = detail.type === 'grid'

  const columns: Column<RunRow>[] = []
  if (detail.config_count > 1) columns.push({ key: 'config', header: grid ? 'Combinación' : 'Configuración', render: (row) => row.config })
  columns.push(
    { key: 'instance', header: 'Instancia', render: (row) => <span className="font-medium text-heading">{instanceShort(row.instance)}</span> },
    { key: 'run', header: 'Corrida', numeric: true, render: (row) => row.run },
    { key: 'seed', header: 'Semilla', numeric: true, render: (row) => row.seed ?? '—' },
    { key: 'value', header: 'Distancia', numeric: true, render: (row) => fixed(row.value) },
    { key: 'gap', header: 'Gap', numeric: true, render: (row) => signedPercent(row.gap) },
    { key: 'time', header: 'Tiempo', numeric: true, render: (row) => `${fixed(row.execution_time, 1)} s` },
    { key: 'feasible', header: 'Factible', render: (row) => (row.feasible ? 'Sí' : <span className="font-medium text-bad">No</span>) },
  )
  if (!grid) {
    columns.push({ key: 'assignment', header: 'Reparto ganador', render: (row) => (
      <span className="text-xs">{row.assignment ? operatorLabel(row.assignment, labels) : '—'}</span>) })
  }

  return (
    <>
      <FilterBar>
        {!grid && detail.config_count > 1 && (
          <Field label="Configuración">
            <select className={fieldClass} value={config} onChange={(event) => setConfig(event.target.value)}>
              <option value="">Todas</option>
              {detail.configs.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>
        )}
        {grid && (
          <Field label="Combinación">
            <input className={`${fieldClass} w-36`} placeholder="config80" defaultValue={config}
              onKeyDown={(event) => event.key === 'Enter' && setConfig(event.currentTarget.value.trim())}
              onBlur={(event) => setConfig(event.target.value.trim())} />
          </Field>
        )}
        {instances.length > 1 && (
          <Field label="Instancia">
            <select className={fieldClass} value={instance} onChange={(event) => setInstance(event.target.value)}>
              <option value="">Todas</option>
              {instances.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>
        )}
      </FilterBar>
      {runs.loading && !runs.data ? <Skeleton className="h-96" /> : runs.error ? <ErrorState message={runs.error.message} onRetry={runs.retry} /> : (
        <>
          <DataTable rows={runs.data?.rows ?? []} columns={columns} rowKey={(row) => `${row.config}/${row.instance}/${row.run}`}
            empty="Ninguna corrida con estos filtros."
            onRowClick={(row) => navigate(`/lanzamientos/${detail.id}/corridas/${row.config}/${row.instance}/${row.run}`)} />
          <Pagination offset={offset} limit={LIMIT} total={runs.data?.total ?? 0} onChange={(value) => setPage(String(value))} />
        </>
      )}
    </>
  )
}
