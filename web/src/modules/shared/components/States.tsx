import type { ReactNode } from 'react'

/** Bloque gris con la forma aproximada del contenido mientras carga. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-xl bg-neutral-soft ${className}`} />
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center">
      <p className="font-medium text-heading">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-lg text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry, detail }: { message: string; onRetry?: () => void; detail?: string }) {
  return (
    <div role="alert" className="rounded-xl border border-bad/30 bg-bad-soft p-5">
      <p className="font-medium text-bad">No se pudieron cargar los datos</p>
      <p className="mt-1 text-sm text-body">{message}</p>
      <div className="mt-3 flex items-center gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-heading hover:bg-surface-hover">
            Reintentar
          </button>
        )}
        {detail && (
          <details className="text-xs text-muted">
            <summary className="cursor-pointer">Detalle técnico</summary>
            <pre className="mt-1 whitespace-pre-wrap">{detail}</pre>
          </details>
        )}
      </div>
    </div>
  )
}
