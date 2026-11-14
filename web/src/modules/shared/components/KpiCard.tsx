import type { ReactNode } from 'react'
import { Info } from './Info'

interface Props {
  label: string
  value: ReactNode
  detail?: ReactNode
  info?: string
  primary?: boolean
}

/** Tarjeta de cifra clave: qué mide, el valor y sobre qué datos. La protagonista (primary) es más grande. */
export function KpiCard({ label, value, detail, info, primary = false }: Props) {
  return (
    <div className={`rounded-xl border border-line-soft bg-surface p-4 ${primary ? 'sm:col-span-2' : ''}`}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <span>{label}</span>
        {info && <Info text={info} label={`Qué es: ${label}`} />}
      </div>
      <div className={`tabular mt-1.5 font-semibold text-heading ${primary ? 'text-4xl' : 'text-2xl'}`}>{value}</div>
      {detail && <div className="mt-1 text-xs text-muted">{detail}</div>}
    </div>
  )
}
