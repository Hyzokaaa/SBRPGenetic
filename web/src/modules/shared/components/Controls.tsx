import { useState, type ReactNode } from 'react'
import { buttonClass, fieldClass } from '../styles'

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

/**
 * Campo numérico entero que deja borrar y escribir libremente; el valor se valida (y se ajusta a [min, max]) al salir
 * del campo o pulsar Intro, no en cada tecla.
 */
export function NumberInput({ value, onChange, min, max, className = 'w-24', ...rest }: {
  value: number
  onChange: (value: number) => void
  min: number
  max?: number
  className?: string
  id?: string
  'aria-label'?: string
}) {
  const [text, setText] = useState(String(value))
  const [editing, setEditing] = useState(false)
  const clamp = (raw: string) => {
    const parsed = Number.parseInt(raw, 10)
    if (Number.isNaN(parsed)) return value
    return Math.min(max ?? Number.MAX_SAFE_INTEGER, Math.max(min, parsed))
  }
  const commit = () => {
    const next = clamp(text)
    setEditing(false)
    setText(String(next))
    if (next !== value) onChange(next)
  }
  return (
    <input {...rest} type="number" inputMode="numeric" min={min} max={max} className={`${fieldClass} ${className}`}
      value={editing ? text : String(value)}
      onFocus={() => { setText(String(value)); setEditing(true) }}
      onChange={(event) => {
        setText(event.target.value)
        // Los valores válidos se aplican al momento (la estimación de Comparar se actualiza mientras se escribe)
        const parsed = Number.parseInt(event.target.value, 10)
        if (!Number.isNaN(parsed) && parsed >= min && parsed <= (max ?? Number.MAX_SAFE_INTEGER)) onChange(parsed)
      }}
      onBlur={commit} onKeyDown={(event) => event.key === 'Enter' && commit()} />
  )
}
