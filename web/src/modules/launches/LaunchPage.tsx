import { useCallback } from 'react'
import { Link, useParams } from 'react-router'
import { useApi } from '../shared/api'
import { Badge } from '../shared/components/Controls'
import { buttonClass } from '../shared/styles'
import { PageHeader } from '../shared/components/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { Tabs, type Tab } from '../shared/components/Tabs'
import { launchDate } from '../shared/format'
import type { GridAnalysis, LaunchDetail, RunDetail, RunPage } from '../shared/types'
import { BatchSummary } from './BatchSummary'
import { GridEffects, GridInteractions, GridRanking } from './GridView'
import { LaunchInstances } from './LaunchInstances'
import { launchKind, launchSummary } from './launchLabels'
import { LaunchRuns } from './LaunchRuns'
import { ReportPanel } from './ReportPanel'
import { RunView } from './RunView'

/** Lanzamiento de Resolver: una sola corrida, que se muestra directamente. */
function SolveLaunch({ detail }: { detail: LaunchDetail }) {
  const first = useApi<RunPage>(`/api/launches/${detail.id}/runs?limit=1`)
  const row = first.data?.rows[0]
  const run = useApi<RunDetail>(row ? `/api/launches/${detail.id}/runs/${row.config}/${row.instance}/${row.run}` : null)
  if (first.error || run.error) return <ErrorState message={(first.error ?? run.error)!.message} />
  if (!run.data) return <Skeleton className="h-96" />
  return <RunView run={run.data} type="solve" />
}

function GridTabs({ detail }: { detail: LaunchDetail }) {
  const grid = useApi<GridAnalysis>(`/api/launches/${detail.id}/grid?limit=200`)
  if (grid.loading) return <Skeleton className="h-96" />
  if (grid.error || !grid.data) return <ErrorState message={grid.error?.message ?? 'Respuesta vacía.'} onRetry={grid.retry} />
  return (
    <Tabs tabs={[
      { id: 'ranking', label: 'Ranking', content: <GridRanking grid={grid.data} /> },
      { id: 'factores', label: 'Efecto de cada factor', content: <GridEffects grid={grid.data} /> },
      { id: 'interacciones', label: 'Interacciones', content: <GridInteractions launchId={detail.id} grid={grid.data} /> },
      { id: 'corridas', label: 'Corridas', content: <LaunchRuns detail={detail} /> },
    ]} />
  )
}

export function LaunchPage() {
  const { launch = '' } = useParams()
  const { data, error, loading, retry } = useApi<LaunchDetail>(`/api/launches/${launch}`)
  const reload = useCallback(() => retry(), [retry])
  const crumbs = [{ label: 'Lanzamientos', to: '/lanzamientos' }, { label: launchDate(launch) }]

  if (loading && !data) return <><PageHeader title={`Lanzamiento ${launchDate(launch)}`} objective="Cargando…" crumbs={crumbs} /><Skeleton className="h-96" /></>
  if (error?.status === 404) {
    return (
      <>
        <PageHeader title="Lanzamiento no encontrado" objective={error.message} crumbs={crumbs} />
        <EmptyState title="No existe este lanzamiento" action={<Link to="/lanzamientos" className={buttonClass.primary}>Ver los lanzamientos</Link>}>
          Puede que se haya borrado la carpeta de results/ o que el enlace esté incompleto.
        </EmptyState>
      </>
    )
  }
  if (error || !data) return <ErrorState message={error?.message ?? 'Respuesta vacía.'} onRetry={retry} />

  const objective = {
    grid: 'Qué combinación de operadores funciona mejor y qué efecto tiene cada uno',
    solve: 'Una instancia resuelta desde la interfaz',
    batch: data.config_count > 1 ? 'Qué configuración funciona mejor sobre las mismas instancias y semillas'
      : `Calidad de ${data.configs[0]} frente al mejor conocido y a los trabajos anteriores`,
  }[data.type]
  const report: Tab = { id: 'informe', label: data.report.length ? 'Informe' : 'Informe (sin generar)',
    content: <ReportPanel detail={data} onGenerated={reload} /> }
  const context = (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge tone="primary">{launchKind(data)}</Badge>
      <span>{launchSummary(data)}</span>
      <span>· {data.source === 'web' ? 'lanzado desde la interfaz' : 'lanzado por consola'}</span>
      {data.job_id && <Link to={`/trabajos`} className="text-primary hover:underline">· trabajo {data.job_id}</Link>}
      {data.commit && <span title={data.dirty ? 'Con cambios sin confirmar' : undefined}>· código {data.commit.slice(0, 7)}{data.dirty ? ' (modificado)' : ''}</span>}
      {data.feasible != null && data.feasible < 1 && <Badge tone="bad">{Math.round((1 - data.feasible) * 100)} % de corridas infactibles</Badge>}
    </span>
  )

  return (
    <>
      <PageHeader title={`Lanzamiento ${launchDate(data.id)}`} objective={objective} crumbs={crumbs} context={context} />
      {data.type === 'solve' ? <SolveLaunch detail={data} /> : data.type === 'grid' ? <GridTabs detail={data} /> : (
        <Tabs tabs={[
          { id: 'resumen', label: 'Resumen', content: <BatchSummary detail={data} /> },
          { id: 'instancias', label: `Instancias (${data.instances})`, content: <LaunchInstances launchId={data.id} /> },
          { id: 'corridas', label: `Corridas (${data.runs.toLocaleString('en-US')})`, content: <LaunchRuns detail={data} /> },
          report,
        ]} />
      )}
    </>
  )
}
