import type { ReactNode } from 'react'
import { Link } from 'react-router'

export interface Crumb {
  label: string
  to?: string
}

interface Props {
  title: string
  objective: string
  action?: ReactNode
  crumbs?: Crumb[]
  context?: ReactNode
}

/** Cabecera común: migas de pan, título, frase de objetivo, acción principal y línea de contexto. */
export function PageHeader({ title, objective, action, crumbs, context }: Props) {
  return (
    <header className="mb-6">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Migas de pan" className="mb-2 text-xs text-muted">
          {crumbs.map((crumb, index) => (
            <span key={crumb.label}>
              {index > 0 && <span className="mx-1.5 text-subtle">›</span>}
              {crumb.to ? (
                <Link to={crumb.to} className="hover:text-primary">
                  {crumb.label}
                </Link>
              ) : (
                <span>{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-heading">{title}</h1>
          <p className="mt-1 text-sm text-muted">{objective}</p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {context && <div className="mt-3 text-xs text-muted">{context}</div>}
    </header>
  )
}
