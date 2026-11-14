import { Link, useNavigate } from 'react-router'
import { useApi } from '../shared/api'
import { ChartFrame } from '../shared/components/ChartFrame'
import { DataTable, type Column } from '../shared/components/DataTable'
import { KpiCard } from '../shared/components/KpiCard'
import { PageHeader } from '../shared/components/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { Tabs } from '../shared/components/Tabs'
import { fixed, instanceShort, integer, launchDate, percent, signedPercent } from '../shared/format'
import type { GapDistribution, Overview, OverviewInstance } from '../shared/types'
import { GapBoxPlot } from './GapBoxPlot'
import { GapScatter } from './GapScatter'
import { ReferenceBars } from './ReferenceBars'

const STATUS_LABELS: Record<OverviewInstance['status'], string> = {
  optimal: 'Óptimo alcanzado',
  best_known: 'Iguala el mejor conocido',
  new_best: 'Nuevo mejor conocido',
  above: 'Por encima',
  unknown: 'Sin referencia',
}

const instanceColumns: Column<OverviewInstance>[] = [
  { key: 'name', header: 'Instancia', render: (row) => <span className="font-medium text-heading">{instanceShort(row.name)}</span> },
  { key: 'size', header: 'Paradas · estudiantes · w', render: (row) => `${row.stops} · ${row.students} · ${row.w}` },
  { key: 'best', header: 'Nuestro mejor', numeric: true, render: (row) => fixed(row.best) },
  { key: 'known', header: 'Mejor conocido', numeric: true, render: (row) => fixed(row.best_known) },
  { key: 'gap', header: 'Gap', numeric: true, render: (row) => signedPercent(row.gap) },
  { key: 'status', header: 'Estado', render: (row) => STATUS_LABELS[row.status] },
]

const distributionColumns: Column<GapDistribution>[] = [
  { key: 'w', header: 'Distancia a pie (w)', render: (row) => row.w },
  { key: 'n', header: 'Instancias', numeric: true, render: (row) => row.n },
  { key: 'mean', header: 'Gap medio', numeric: true, render: (row) => signedPercent(row.mean) },
  { key: 'median', header: 'Mediana', numeric: true, render: (row) => signedPercent(row.median) },
  { key: 'q1', header: 'Cuartil 1', numeric: true, render: (row) => signedPercent(row.q1) },
  { key: 'q3', header: 'Cuartil 3', numeric: true, render: (row) => signedPercent(row.q3) },
  { key: 'max', header: 'Máximo', numeric: true, render: (row) => signedPercent(row.max) },
]

function OverviewSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando el panorama">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Skeleton className="h-28 sm:col-span-2" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-36" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  )
}

export function OverviewPage() {
  const navigate = useNavigate()
  const { data, error, loading, retry } = useApi<Overview>('/api/overview')
  const header = (
    <PageHeader
      title="Panorama"
      objective="Calidad de la configuración recomendada en las 120 instancias de Schittekat et al. (2013)"
      action={
        data && (
          <Link to={`/lanzamientos/${data.launch.id}?tab=informe`}
            className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-contrast hover:bg-primary-hover">
            Abrir informe
          </Link>
        )
      }
      context={
        data && (
          <>
            {data.config} (recomendada) · lanzamiento {launchDate(data.launch.id)} · {data.launch.instances} instancias ×{' '}
            {data.launch.seeds} semillas ·{' '}
            <Link to="/lanzamientos" className="font-medium text-primary hover:underline">cambiar en Lanzamientos ›</Link>
          </>
        )
      }
    />
  )

  if (loading) return <>{header}<OverviewSkeleton /></>
  if (error?.status === 404) {
    return (
      <>
        {header}
        <EmptyState title="Aún no hay resultados de la configuración recomendada">
          {error.message} Genéralos con <code>python app/main.py --configs 19 --runs 10</code> o desde Comparar.
        </EmptyState>
      </>
    )
  }
  if (error || !data) return <>{header}<ErrorState message={error?.message ?? 'Respuesta vacía.'} onRetry={retry} /></>

  const { quality, launch } = data
  const worst = [...data.instances].filter((item) => item.gap != null).sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0)).slice(0, 10)
  const newBest = data.instances.filter((item) => item.status === 'new_best').sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0))
  const openInstance = (row: OverviewInstance) => navigate(`/instancias/${row.name}`)

  return (
    <>
      {header}
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            primary
            label="Gap medio sobre el mejor conocido"
            value={signedPercent(quality.gap_mean)}
            detail={<>mediana {signedPercent(quality.gap_median)} · mejor resultado de {launch.seeds} semillas en cada una de las {launch.instances} instancias</>}
            info="Diferencia relativa entre nuestra mejor solución de cada instancia y el mejor valor conocido (óptimo del MIP, GRASP+VND de Schittekat o la tesis de Pérez Pérez). 0 % lo iguala; negativo lo mejora. La mediana es mucho menor que la media porque unas pocas instancias difíciles suben la media."
          />
          <KpiCard
            label="Iguala o mejora el mejor conocido"
            value={<>{quality.reach_best_known} <span className="text-base font-medium text-muted">de {launch.instances}</span></>}
            detail={<>{percent(quality.reach_best_known / launch.instances, 0)} de las instancias · {quality.new_best} son nuevos mejores conocidos</>}
            info="Instancias en que nuestra mejor solución es igual (diferencia menor que 0.05 %) o más corta que el mejor valor conocido. Los nuevos mejores conocidos se comprueban contra la cota inferior publicada."
          />
          <KpiCard
            label="Óptimo alcanzado"
            value={<>{quality.optimal_reached} <span className="text-base font-medium text-muted">de {quality.optimal_total}</span></>}
            detail={<>{percent(quality.optimal_reached / quality.optimal_total, 0)} de las instancias con óptimo probado</>}
            info="Instancias cuyo óptimo está probado (resuelto por el MIP de Schittekat et al. o con cota inferior igual al mejor valor) y que nuestra mejor solución alcanza."
          />
          <KpiCard
            label="Tiempo por corrida"
            value={`${fixed(quality.time_mean, 1)} s`}
            detail={<>media de {integer(launch.runs)} corridas</>}
            info="Tiempo medio de una corrida (todas las instancias). Schittekat et al. usaban hasta una hora por instancia y la tesis de Pérez Pérez entre 30 y 56 minutos en las de 1600 estudiantes (máquinas distintas)."
          />
        </div>

        <ReferenceBars references={data.references} />

        <div className="grid gap-4 lg:grid-cols-2">
          <ChartFrame
            title="Gap de cada instancia"
            description="Un punto por instancia; pulsa uno para abrir la instancia."
            info="Eje horizontal: número de estudiantes (escala logarítmica). Vertical: gap sobre el mejor valor conocido. Color: distancia máxima a pie (w). Por debajo de la línea de 0 % mejoramos el mejor conocido."
            table={<DataTable rows={[...data.instances].sort((a, b) => a.number - b.number)} columns={instanceColumns}
              rowKey={(row) => row.name} onRowClick={openInstance} />}
          >
            <GapScatter instances={data.instances} />
          </ChartFrame>
          <ChartFrame
            title="Gap según la distancia a pie"
            description="Cuanto más pueden caminar los estudiantes, más importa cómo se reparten entre paradas."
            info="Caja: del primer al tercer cuartil; línea gruesa: mediana; círculo: media; bigotes: mínimo y máximo."
            table={<DataTable rows={data.gap_by_w} columns={distributionColumns} rowKey={(row) => String(row.w)} />}
          >
            <GapBoxPlot groups={data.gap_by_w} />
          </ChartFrame>
        </div>

        <Tabs
          tabs={[
            {
              id: 'peores',
              label: 'Peores instancias',
              content: <DataTable rows={worst} columns={instanceColumns} rowKey={(row) => row.name} onRowClick={openInstance} />,
            },
            {
              id: 'nuevos',
              label: `Nuevos mejores conocidos (${newBest.length})`,
              content: (
                <DataTable rows={newBest} columns={instanceColumns} rowKey={(row) => row.name} onRowClick={openInstance}
                  empty="Ninguna instancia mejora el mejor valor conocido." />
              ),
            },
            {
              id: 'tipo',
              label: 'Por distancia a pie',
              content: <DataTable rows={data.gap_by_w} columns={distributionColumns} rowKey={(row) => String(row.w)} />,
            },
          ]}
        />
      </div>
    </>
  )
}
