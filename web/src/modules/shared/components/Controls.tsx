import type { ReactNode } from 'react'
import { buttonClass } from '../styles'

/** Control con su etiqueta visible encima (filtros y formularios en una fila). */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-muted">
      {label}
      {children}
    </label>
  )
}

/** Grupo de opciones excluyentes en forma de botones (filtros cortos: tipo, w, estado). */
export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="flex flex-col gap-1 text-xs font-medium text-muted">
      <span>{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5">
        {options.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
            className={`rounded-md px-2.5 py-1.5 text-sm font-medium ${option.value === value
              ? 'bg-surface-active text-primary' : 'text-body hover:text-heading'}`}>
            {option.label}
            {option.count != null && <span className="ml-1 text-xs text-muted">{option.count}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Fila de filtros encima de una tabla o gráfica. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-end gap-3">{children}</div>
}

/** Etiqueta pequeña (tipo de lanzamiento, recomendada, …). */
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'primary' | 'good' | 'bad' }) {
  const tones = {
    neutral: 'bg-neutral-soft text-body',
    primary: 'bg-surface-active text-primary',
    good: 'bg-good-soft text-good',
    bad: 'bg-bad-soft text-bad',
  }
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

/** Paginación de una tabla («1–50 de 1 200»). */
export function Pagination({ offset, limit, total, onChange }: { offset: number; limit: number; total: number; onChange: (offset: number) => void }) {
  if (total <= limit) return null
  return (
    <div className="mt-3 flex items-center justify-end gap-3 text-sm text-muted">
      <span className="tabular">{offset + 1}–{Math.min(total, offset + limit)} de {total.toLocaleString('en-US')}</span>
      <button type="button" className={buttonClass.secondary} disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>Anterior</button>
      <button type="button" className={buttonClass.secondary} disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>Siguiente</button>
    </div>
  )
}
