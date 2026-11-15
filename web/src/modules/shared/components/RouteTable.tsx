import { ROUTE_COLORS } from '../colors'
import { fixed } from '../format'
import type { RouteRow } from '../routes'
import { DataTable, type Column } from './DataTable'

/** Tabla de rutas con el color de cada una en el mapa; pulsar una fila la resalta. */
export function RouteTable({ rows, capacity, onSelect }: { rows: RouteRow[]; capacity?: number; onSelect?: (index: number) => void }) {
  const columns: Column<RouteRow>[] = [
    { key: 'route', header: 'Ruta', sort: (row) => row.index, render: (row) => (
      <span className="inline-flex items-center gap-2 font-medium text-heading">
        <span className="h-3 w-3 rounded-full" style={{ background: ROUTE_COLORS[row.index % ROUTE_COLORS.length] }} />
        {row.index + 1}
      </span>) },
    { key: 'stops', header: 'Paradas (en orden)', render: (row) => row.stops.join(' → ') },
    { key: 'students', header: capacity ? `Estudiantes (de ${capacity})` : 'Estudiantes', numeric: true,
      sort: (row) => row.students, render: (row) => row.students },
    { key: 'length', header: 'Distancia', numeric: true, sort: (row) => row.length, render: (row) => fixed(row.length) },
  ]
  return <DataTable rows={rows} columns={columns} rowKey={(row) => String(row.index)} empty="Aún no hay solución."
    onRowClick={onSelect ? (row) => onSelect(row.index) : undefined} />
}
