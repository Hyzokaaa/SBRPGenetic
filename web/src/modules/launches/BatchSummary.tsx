import { Link } from 'react-router'
import { ReferenceBars } from '../overview/ReferenceBars'
import { useApi } from '../shared/api'
import { seriesColor } from '../shared/colors'
import { BoxPlot } from '../shared/components/BoxPlot'
import { ChartFrame } from '../shared/components/ChartFrame'
import { DataTable, type Column } from '../shared/components/DataTable'
import { KpiCard } from '../shared/components/KpiCard'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, percent, pValue, signedPercent } from '../shared/format'
import type { Distribution, LaunchComparison, LaunchDetail, PairComparison, Quality } from '../shared/types'
import { wColor } from '../overview/colors'

type QualityRow = LaunchDetail['quality'][number]

function quartiles(values: number[]): Distribution {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (p: number) => {
    const position = (sorted.length - 1) * p
    const low = Math.floor(position)
    return sorted[low] + (sorted[Math.ceil(position)] - sorted[low]) * (position - low)
  }
  return { n: sorted.length, min: sorted[0], q1: at(0.25), median: at(0.5), q3: at(0.75), max: sorted[sorted.length - 1],
    mean: sorted.reduce((total, value) => total + value, 0) / sorted.length }
}

/** Gap de la configuración según la distancia a pie (w), a partir de los resultados por instancia. */
function GapByW({ launchId, config }: { launchId: string; config: string }) {
  const comparison = useApi<LaunchComparison>(`/api/launches/${launchId}/comparison`)
  if (comparison.loading) return <Skeleton className="h-72" />
  if (comparison.error || !comparison.data) return null
  const byW = new Map<number, number[]>()
  for (const item of comparison.data.instances) {
    const gap = item.results[config]?.gap
    if (gap != null) byW.set(item.w, [...(byW.get(item.w) ?? []), gap])
  }
  const groups = [...byW.entries()].sort(([a], [b]) => a - b)
  return (
    <ChartFrame title="Gap según la distancia a pie" description="Cuanto más pueden caminar los estudiantes, más importa cómo se reparten entre paradas."
      info="Caja: del primer al tercer cuartil del gap por instancia; línea gruesa: mediana; círculo: media; bigotes: mínimo y máximo.">
      <BoxPlot label="Diagrama de caja del gap según la distancia a pie" groups={groups.map(([w, values]) => ({
        ...quartiles(values), key: String(w), label: `w = ${w}`, sublabel: `${values.length} inst.`, color: wColor(w) }))} />
    </ChartFrame>
  )
}

/** Una configuración: cifras clave, comparación con los trabajos anteriores y gap según la distancia a pie. */
function SingleConfig({ quality, seeds, launchId }: { quality: QualityRow; seeds: number; launchId: string }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard primary label="Gap medio sobre el mejor conocido" value={signedPercent(quality.gap_mean)}
          detail={<>mediana {signedPercent(quality.gap_median)} · mejor de {seeds} semillas en {quality.instances} instancias</>}
          info="Diferencia relativa entre la mejor solución de cada instancia (de todas las semillas) y el mejor valor conocido. 0 % lo iguala; negativo lo mejora." />
        <KpiCard label="Iguala o mejora el mejor conocido" value={<>{quality.reach_best_known} <span className="text-base font-medium text-muted">de {quality.instances}</span></>}
          detail={<>{quality.new_best} son nuevos mejores conocidos</>} />
        <KpiCard label="Óptimo alcanzado" value={<>{quality.optimal_reached} <span className="text-base font-medium text-muted">de {quality.optimal_total}</span></>}
          detail="instancias con óptimo probado" />
        <KpiCard label="Tiempo por corrida" value={`${fixed(quality.time_mean, 1)} s`}
          detail={<>{percent(quality.feasible, 0)} de corridas factibles</>} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ReferenceBars references={quality.references} />
        <GapByW launchId={launchId} config={quality.config} />
      </div>
    </div>
  )
}

const pairColumns: Column<PairComparison>[] = [
  { key: 'pair', header: 'Comparación', render: (row) => (
    <span className="whitespace-nowrap font-medium text-heading">{row.config} <span className="font-normal text-muted">vs</span> {row.versus}</span>) },
  { key: 'better', header: `Mejor`, numeric: true, sort: (row) => row.better, render: (row) => row.better },
  { key: 'equal', header: 'Igual', numeric: true, sort: (row) => row.equal, render: (row) => row.equal },
  { key: 'worse', header: 'Peor', numeric: true, sort: (row) => row.worse, render: (row) => row.worse },
  { key: 'difference', header: 'Dif. media', numeric: true, sort: (row) => row.mean_difference, render: (row) => signedPercent(row.mean_difference) },
  { key: 'p', header: 'p (Holm)', numeric: true, sort: (row) => row.p_holm, render: (row) => (
    <span className={row.p_holm != null && row.p_holm < 0.05 ? 'font-semibold text-heading' : 'text-muted'}>{pValue(row.p_holm)}</span>) },
]

/** Varias configuraciones: ranking, distribución del gap y comparaciones por pares. */
function SeveralConfigs({ detail }: { detail: LaunchDetail }) {
  const comparison = useApi<LaunchComparison>(`/api/launches/${detail.id}/comparison`)
  const order = detail.configs
  const color = (config: string) => seriesColor(Math.max(0, order.indexOf(config)))
  const columns: Column<Quality>[] = [
    { key: 'position', header: '#', numeric: true, render: (row) => detail.quality.indexOf(row as QualityRow) + 1 },
    { key: 'config', header: 'Configuración', sort: (row) => row.config, render: (row) => (
      <span className="inline-flex items-center gap-2 font-medium text-heading">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: color(row.config) }} />
        <Link to={`/configuraciones/${row.config}`} onClick={(event) => event.stopPropagation()} className="hover:text-primary hover:underline">{row.config}</Link>
      </span>) },
    { key: 'gap', header: 'Gap medio', numeric: true, sort: (row) => row.gap_mean, render: (row) => signedPercent(row.gap_mean) },
    { key: 'median', header: 'Mediana', numeric: true, sort: (row) => row.gap_median, render: (row) => signedPercent(row.gap_median) },
    { key: 'reach', header: 'Iguala o mejora', numeric: true, sort: (row) => row.reach_best_known, render: (row) => `${row.reach_best_known} de ${row.instances}` },
    { key: 'optimal', header: 'Óptimos', numeric: true, sort: (row) => row.optimal_reached, render: (row) => `${row.optimal_reached} de ${row.optimal_total}` },
    { key: 'time', header: 'Tiempo por corrida', numeric: true, sort: (row) => row.time_mean, render: (row) => `${fixed(row.time_mean, 1)} s` },
  ]
  return (
    <div className="space-y-4">
      <section aria-label="Ranking de configuraciones">
        <h2 className="mb-2 text-sm font-semibold text-heading">Ranking por gap medio (mejor de {detail.seeds} semillas por instancia)</h2>
        <DataTable rows={detail.quality} columns={columns} rowKey={(row) => row.config} />
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame title="Gap por configuración" description="Una caja por configuración sobre las mismas instancias."
          info="Caja: del primer al tercer cuartil del gap por instancia; línea gruesa: mediana; círculo: media; bigotes: mínimo y máximo.">
          <BoxPlot label="Diagrama de caja del gap por configuración" groups={detail.gap_by_config.map((group) => ({
            ...group, key: group.config, label: group.config, sublabel: `${group.n} inst.`, color: color(group.config) }))} />
        </ChartFrame>
        <section className="rounded-xl border border-line-soft bg-surface p-4" aria-label="Comparaciones por pares">
          <h2 className="text-sm font-semibold text-heading">Comparaciones por pares</h2>
          <p className="mb-3 mt-0.5 text-xs text-muted">
            Instancias en que la primera es mejor, igual o peor que la segunda. El p-valor de Wilcoxon está ajustado por Holm
            para varias comparaciones: por debajo de 0.05 (en negrita) la diferencia es significativa.
          </p>
          {comparison.loading ? <Skeleton className="h-40" /> : comparison.error
            ? <ErrorState message={comparison.error.message} onRetry={comparison.retry} />
            : <DataTable rows={comparison.data?.pairs ?? []} columns={pairColumns} rowKey={(row) => `${row.config}-${row.versus}`} />}
        </section>
      </div>
    </div>
  )
}

export function BatchSummary({ detail }: { detail: LaunchDetail }) {
  if (detail.quality.length === 1) return <SingleConfig quality={detail.quality[0]} seeds={detail.seeds} launchId={detail.id} />
  return <SeveralConfigs detail={detail} />
}
