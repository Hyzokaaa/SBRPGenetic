import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DataTable, type Column } from './DataTable'

interface Row { name: string; gap: number | null }
const rows: Row[] = [{ name: 'inst2', gap: 0.05 }, { name: 'inst10', gap: null }, { name: 'inst1', gap: -0.01 }]
const columns: Column<Row>[] = [
  { key: 'name', header: 'Instancia', sort: (row) => row.name, render: (row) => row.name },
  { key: 'gap', header: 'Gap', numeric: true, sort: (row) => row.gap, render: (row) => String(row.gap ?? '—') },
]
const names = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent)

describe('DataTable', () => {
  it('ordena por columna, en orden natural y con los vacíos al final', async () => {
    render(<DataTable rows={rows} columns={columns} rowKey={(row) => row.name} />)
    expect(names()).toEqual(['inst2', 'inst10', 'inst1'])
    await userEvent.click(screen.getByRole('button', { name: /Instancia/ }))
    expect(names()).toEqual(['inst1', 'inst2', 'inst10'])
    // Las numéricas empiezan de mayor a menor; el vacío sigue al final
    await userEvent.click(screen.getByRole('button', { name: /Gap/ }))
    expect(names()).toEqual(['inst2', 'inst1', 'inst10'])
    await userEvent.click(screen.getByRole('button', { name: /Gap/ }))
    expect(names()).toEqual(['inst1', 'inst2', 'inst10'])
    expect(screen.getByRole('columnheader', { name: /Gap/ })).toHaveAttribute('aria-sort', 'ascending')
  })
  it('avisa al pulsar una fila y muestra un texto si no hay filas', async () => {
    const onRowClick = vi.fn()
    const { rerender } = render(<DataTable rows={rows} columns={columns} rowKey={(row) => row.name} onRowClick={onRowClick} />)
    await userEvent.click(screen.getByText('inst10'))
    expect(onRowClick).toHaveBeenCalledWith(rows[1])
    rerender(<DataTable rows={[]} columns={columns} rowKey={(row) => row.name} empty="Nada que mostrar." />)
    expect(screen.getByText('Nada que mostrar.')).toBeInTheDocument()
  })
})
