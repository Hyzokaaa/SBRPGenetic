import { useState, type ReactNode } from 'react'
import { Info } from './Info'

interface Props {
  title: string
  description?: string
  info?: string
  children: ReactNode
  table?: ReactNode
  className?: string
}

/** Marco de gráfica: título, descripción y una vista alternativa en tabla (accesibilidad y datos exactos). */
export function ChartFrame({ title, description, info, children, table, className = '' }: Props) {
  const [showTable, setShowTable] = useState(false)
  return (
    <section aria-label={title} className={`rounded-xl border border-line-soft bg-surface p-4 ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-heading">
            {title}
            {info && <Info text={info} label={`Sobre la gráfica: ${title}`} />}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
        </div>
        {table && (
          <button type="button" onClick={() => setShowTable((value) => !value)} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface-active">
            {showTable ? 'Ver gráfica' : 'Ver tabla'}
          </button>
        )}
      </div>
      {showTable && table ? <div className="max-h-80 overflow-auto">{table}</div> : children}
    </section>
  )
}
