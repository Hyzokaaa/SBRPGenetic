import { useState, type ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  numeric?: boolean
  /** Valor por el que se ordena la columna al pulsar su cabecera (sin él, la columna no se ordena). */
  sort?: (row: T) => number | string | null | undefined
}

export interface SortState {
  key: string
  descending: boolean
}

function compare(a: number | string | null | undefined, b: number | string | null | undefined) {
  // Los vacíos van siempre al final
  if (a == null || (typeof a === 'number' && Number.isNaN(a))) return b == null ? 0 : 1
  if (b == null || (typeof b === 'number' && Number.isNaN(b))) return -1
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es', { numeric: true })
}

/**
 * Tabla con columnas numéricas alineadas a la derecha, filas opcionalmente clicables y orden por columna (las que
 * definen sort). El orden puede ser interno o controlado desde fuera (para guardarlo en la URL).
 */
export function DataTable<T>({ rows, columns, rowKey, onRowClick, empty = 'Sin datos.', sort, onSortChange, defaultSort,
  caption }: {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  empty?: string
  sort?: SortState | null
  onSortChange?: (sort: SortState) => void
  defaultSort?: SortState
  caption?: string
}) {
  const [internal, setInternal] = useState<SortState | null>(defaultSort ?? null)
  const active = sort !== undefined ? sort : internal
  const column = active ? columns.find((item) => item.key === active.key && item.sort) : undefined
  const sorted = column
    ? [...rows].sort((a, b) => {
        const order = compare(column.sort!(a), column.sort!(b))
        const missing = column.sort!(a) == null || column.sort!(b) == null
        return active!.descending && !missing ? -order : order
      })
    : rows
  const toggle = (key: string, numeric?: boolean) => {
    const next = { key, descending: active?.key === key ? !active.descending : Boolean(numeric) }
    if (onSortChange) onSortChange(next)
    if (sort === undefined) setInternal(next)
  }

  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted">{empty}</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-line-soft bg-surface">
      <table className="tabular w-full text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line text-left text-xs font-semibold text-muted">
            {columns.map((item) => {
              const current = active?.key === item.key
              return (
                <th key={item.key} scope="col" className={`px-3 py-2.5 ${item.numeric ? 'text-right' : ''}`}
                  aria-sort={current ? (active!.descending ? 'descending' : 'ascending') : undefined}>
                  {item.sort ? (
                    <button type="button" onClick={() => toggle(item.key, item.numeric)}
                      className={`inline-flex items-center gap-1 hover:text-heading ${current ? 'text-heading' : ''}`}>
                      {item.header}
                      <span aria-hidden className={current ? '' : 'opacity-30'}>{current && !active!.descending ? '▲' : '▼'}</span>
                    </button>
                  ) : item.header}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`border-b border-line-soft last:border-0 ${onRowClick ? 'cursor-pointer hover:bg-surface-hover' : ''}`}
            >
              {columns.map((item) => (
                <td key={item.key} className={`px-3 py-2 ${item.numeric ? 'text-right' : ''}`}>
                  {item.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
