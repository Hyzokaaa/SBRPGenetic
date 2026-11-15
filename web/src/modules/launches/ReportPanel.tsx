import { useEffect, useRef, useState } from 'react'
import { postJson } from '../shared/api'
import { useAppData } from '../shared/appDataContext'
import { buttonClass } from '../shared/styles'
import { EmptyState, ErrorState } from '../shared/components/States'
import type { Job, LaunchDetail } from '../shared/types'

const FILES: Record<string, string> = {
  'report.html': 'Abrir informe (HTML)', 'report.pdf': 'PDF', 'report.md': 'Markdown',
  'por_instancia.csv': 'Por instancia (CSV)', 'calidad.csv': 'Calidad (CSV)', 'antecedentes.csv': 'Antecedentes (CSV)',
}

/**
 * Informe del lanzamiento (app/report.py): verlo, descargarlo o generarlo como un trabajo en segundo plano.
 * onGenerated recarga el lanzamiento cuando el trabajo termina.
 */
export function ReportPanel({ detail, onGenerated }: { detail: LaunchDetail; onGenerated: () => void }) {
  const { meta, jobs, refreshJobs } = useAppData()
  const running = jobs.find((job) => job.type === 'report' && job.params.launch === detail.id && job.status === 'running')
  const [jobId, setJobId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const handled = useRef<string | null>(null)
  const tracked = jobs.find((job) => job.id === (jobId ?? running?.id))

  useEffect(() => {
    if (tracked && !jobId) setJobId(tracked.id)
    if (!tracked || tracked.status === 'running' || handled.current === tracked.id) return
    handled.current = tracked.id
    if (tracked.status === 'done') onGenerated()
    else setError(tracked.error ?? 'No se pudo generar el informe.')
  }, [tracked, jobId, onGenerated])

  const generate = () => {
    setError(null)
    postJson<Job>('/api/jobs', { type: 'report', launch: detail.id })
      .then((job) => {
        setJobId(job.id)
        refreshJobs()
      })
      .catch((reason: Error) => setError(reason.message))
  }
  const busy = Boolean(running) || tracked?.status === 'running'
  const button = (
    <button type="button" onClick={generate} disabled={busy || meta?.read_only}
      className={detail.report.length ? buttonClass.secondary : buttonClass.primary}>
      {busy ? 'Generando el informe…' : detail.report.length ? 'Volver a generar' : 'Generar informe'}
    </button>
  )

  return (
    <div className="space-y-4">
      {error && <ErrorState message={error} />}
      {detail.report.length === 0 ? (
        <EmptyState title="Este lanzamiento aún no tiene informe" action={button}>
          Resume la calidad frente al mejor conocido, la comparación con los trabajos anteriores, los nuevos mejores valores y
          los resultados por tipo de instancia, en HTML, PDF y Markdown, con sus tablas en CSV. Tarda unos segundos y se
          genera en segundo plano (puedes seguirlo en Trabajos).
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {detail.report.map((file) => (
              <a key={file} href={`/api/launches/${detail.id}/report/${file}`} rel="noreferrer"
                target={file.endsWith('.html') || file.endsWith('.pdf') ? '_blank' : undefined}
                className={file === 'report.html' ? buttonClass.primary : buttonClass.secondary}>
                {FILES[file] ?? file}
              </a>
            ))}
            <span className="ml-auto">{button}</span>
          </div>
          {detail.report.includes('report.html') && (
            <iframe title="Informe del lanzamiento" src={`/api/launches/${detail.id}/report/report.html`}
              className="h-[75vh] w-full rounded-xl border border-line-soft bg-white" />
          )}
        </>
      )}
    </div>
  )
}
