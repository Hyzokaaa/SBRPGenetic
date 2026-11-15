import { useApi } from '../shared/api'
import { useLabels } from '../shared/appDataContext'
import { Field, FilterBar } from '../shared/components/Controls'
import { fieldClass } from '../shared/styles'
import { DataTable, type Column } from '../shared/components/DataTable'
import { KpiCard } from '../shared/components/KpiCard'
import { ErrorState, Skeleton } from '../shared/components/States'
import { fixed, integer, pValue, signedPercent } from '../shared/format'
import { operatorLabel } from '../shared/labels'
import type { GridAnalysis, GridEffect, GridInteraction, GridRow } from '../shared/types'
import { useQueryParam } from '../shared/useQueryParam'
import { factorLabel } from './launchLabels'

/** Ranking de Friedman de las combinaciones de operadores. */
export function GridRanking({ grid }: { grid: GridAnalysis }) {
  const labels = useLabels()
  const columns: Column<GridRow>[] = [
    { key: 'position', header: '#', numeric: true, sort: (row) => row.position, render: (row) => row.position },
    ...grid.factors.map((factor): Column<GridRow> => ({
      key: factor, header: factorLabel(factor), sort: (row) => operatorLabel(row.levels[factor], labels),
      render: (row) => <span className="text-xs">{operatorLabel(row.levels[factor], labels)}</span>,
    })),
    { key: 'rank', header: 'Rango medio', numeric: true, sort: (row) => row.mean_rank, render: (row) => fixed(row.mean_rank, 1) },
    { key: 'p', header: 'Frente a la 1.ª (Holm)', numeric: true, sort: (row) => row.p_holm, render: (row) => (
      row.p_holm == null ? <span className="text-muted">—</span>
        : <span className={row.p_holm >= 0.05 ? 'font-semibold text-heading' : 'text-muted'}>{pValue(row.p_holm)}</span>) },
    { key: 'gap', header: 'Gap medio', numeric: true, sort: (row) => row.gap_mean, render: (row) => signedPercent(row.gap_mean) },
    { key: 'time', header: 'Tiempo', numeric: true, sort: (row) => row.time_mean, render: (row) => `${fixed(row.time_mean, 1)} s` },
  ]
  const tied = grid.ranking.filter((row) => row.p_holm != null && row.p_holm >= 0.05).length
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Combinaciones" value={integer(grid.combinations)} detail={`${grid.instances} instancias · ${integer(grid.runs)} corridas`} />
        <KpiCard label="Prueba de Friedman" value={pValue(grid.friedman.p_value)}
          detail={`${grid.friedman.blocks} bloques (instancia × semilla)`}
          info="¿Hay diferencias entre las combinaciones? Compara el orden de las combinaciones dentro de cada bloque (misma instancia y misma semilla). Un p-valor bajo indica que no todas rinden igual." />
        <KpiCard label="Sin diferencia significativa con la 1.ª" value={integer(tied)}
          detail="entre las mostradas (p ajustado ≥ 0.05)"
          info="Combinaciones cuya diferencia de rango medio con la mejor no es significativa (prueba post hoc con ajuste de Holm, Demšar 2006). Son candidatas igual de buenas: conviene elegir la más rápida." />
      </div>
      <DataTable rows={grid.ranking} columns={columns} rowKey={(row) => row.config} defaultSort={{ key: 'position', descending: false }}
        caption="Ranking de combinaciones" />
      {grid.combinations > grid.ranking.length && (
        <p className="text-xs text-muted">Se muestran las {grid.ranking.length} primeras de {integer(grid.combinations)} combinaciones.</p>
      )}
    </div>
  )
}

/** Gráfica de puntos: gap medio de cada nivel de un factor (eje ajustado a los datos para ver las diferencias). */
function EffectDots({ effects }: { effects: GridEffect[] }) {
  const labels = useLabels()
  const values = effects.flatMap((effect) => [effect.gap_mean, effect.best_combination]).filter((value): value is number => value != null)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 0.01
  const x = (value: number) => `${4 + ((value - low) / span) * 92}%`
  return (
    <ul className="space-y-2">
      {effects.map((effect) => (
        <li key={effect.level} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-body" title={operatorLabel(effect.level, labels)}>{operatorLabel(effect.level, labels)}</span>
          <span className="relative h-5">
            <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
            {effect.best_combination != null && (
              <span title={`Mejor combinación con este nivel: ${signedPercent(effect.best_combination)}`}
                className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-surface"
                style={{ left: x(effect.best_combination) }} />
            )}
            {effect.gap_mean != null && (
              <span title={`Gap medio: ${signedPercent(effect.gap_mean)}`}
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-surface"
                style={{ left: x(effect.gap_mean) }} />
            )}
          </span>
          <span className="tabular w-16 text-right text-xs font-medium text-heading">{signedPercent(effect.gap_mean)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Efecto principal de cada factor: qué nivel funciona mejor en promedio sobre todas las combinaciones. */
export function GridEffects({ grid }: { grid: GridAnalysis }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">
        Punto relleno: gap medio de todas las combinaciones que usan ese nivel. Círculo: la mejor combinación con ese nivel.
        Cada gráfica tiene su propia escala para que se vean las diferencias.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {grid.factors.map((factor) => (
          <section key={factor} aria-label={factorLabel(factor)} className="rounded-xl border border-line-soft bg-surface p-4">
            <h2 className="mb-3 text-sm font-semibold text-heading">{factorLabel(factor)}</h2>
            <EffectDots effects={grid.effects[factor]} />
          </section>
        ))}
      </div>
    </div>
  )
}

/** Mapa de calor del gap medio para cada par de niveles de dos factores (más oscuro = peor). */
export function GridInteractions({ launchId, grid }: { launchId: string; grid: GridAnalysis }) {
  const labels = useLabels()
  const [rows, setRows] = useQueryParam('filas', grid.factors[0])
  const [columns, setColumns] = useQueryParam('columnas', grid.factors[grid.factors.length - 1])
  const valid = rows !== columns && grid.factors.includes(rows) && grid.factors.includes(columns)
  const { data, error, loading } = useApi<GridInteraction>(valid
    ? `/api/launches/${launchId}/grid/interaction?rows=${rows}&columns=${columns}` : null)
  const values = (data?.values.flat() ?? []).filter((value): value is number => value != null)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const shade = (value: number) => (value - low) / (high - low || 1)

  const select = (label: string, value: string, onChange: (value: string) => void) => (
    <Field label={label}>
      <select className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {grid.factors.map((factor) => <option key={factor} value={factor}>{factorLabel(factor)}</option>)}
      </select>
    </Field>
  )
  return (
    <>
      <FilterBar>
        {select('Filas', rows, setRows)}
        {select('Columnas', columns, setColumns)}
        <p className="pb-2 text-xs text-muted">Gap medio de las combinaciones con cada par de niveles · cuanto más oscuro, peor.</p>
      </FilterBar>
      {!valid ? <p className="text-sm text-muted">Elige dos factores distintos.</p> : loading ? <Skeleton className="h-64" />
        : error || !data ? <ErrorState message={error?.message ?? 'Respuesta vacía.'} /> : (
          <div className="overflow-x-auto rounded-xl border border-line-soft bg-surface">
            <table className="tabular w-full text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">{factorLabel(rows)} \ {factorLabel(columns)}</th>
                  {data.column_levels.map((level) => (
                    <th key={level} scope="col" className="px-3 py-2.5 text-right font-semibold">{operatorLabel(level, labels)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.row_levels.map((level, index) => (
                  <tr key={level} className="border-b border-line-soft last:border-0">
                    <th scope="row" className="px-3 py-2 text-left font-medium text-heading">{operatorLabel(level, labels)}</th>
                    {data.values[index].map((value, column) => (
                      <td key={column} className="px-3 py-2 text-right"
                        style={value == null ? undefined : {
                          // Un solo tono de claro a oscuro, sin pasar del 50 % para que el texto siempre se lea
                          background: `color-mix(in oklab, var(--th-brand) ${Math.round(6 + shade(value) * 44)}%, var(--th-surface))`,
                        }}>
                        {value == null ? <span className="text-subtle">no probado</span> : signedPercent(value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </>
  )
}
