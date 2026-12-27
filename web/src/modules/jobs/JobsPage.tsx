import { Link, useNavigate } from 'react-router'
import { postJson } from '../shared/api'
import { useAppData } from '../shared/appDataContext'
import { DataTable, type Column } from '../shared/components/DataTable'
import { PageHeader } from '../shared/components/PageHeader'
import { EmptyState } from '../shared/components/States'
import { duration, fixed, instanceShort, launchDate, signedPercent } from '../shared/format'
import type { Job, JobStatus } from '../shared/types'

const STATUS: Record<JobStatus, { label: string; className: string }> = {
  running: { label: '● En curso', className: 'text-primary' },
  done: { label: '✓ Terminado', className: 'text-good' },
  failed: { label: '✕ Falló', className: 'text-bad' },
  cancelled: { label: '■ Detenido', className: 'text-muted' },
}

function elapsed(job: Job) {
  const end = job.finished_at ? new Date(job.finished_at) : new Date()
  const seconds = Math.max(0, Math.round((end.getTime() - new Date(job.started_at).getTime()) / 1000))
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

function progressText(job: Job) {
  if (job.status !== 'running') return '—'
  if (job.type === 'report') return 'generando…'
  if (job.type === 'batch' || job.type === 'grid') {
    const { done = 0, total, remaining } = job.progress
    return total ? `${done}/${total} corridas${remaining != null && done ? ` · quedan ~${duration(remaining)}` : ''}` : 'preparando…'
  }
  const { phase, phases_total: total, generation, max_iter: maxIter } = job.progress
  if (phase == null) return 'preparando…'
  const assignment = (total ?? 1) > 1 ? `reparto ${phase + 1}/${total} · ` : ''
  return `${assignment}gen. ${generation ?? 0}/${maxIter ?? '?'}`
}

export function JobsPage() {
  const navigate = useNavigate()
  const { jobs, refreshJobs } = useAppData()
  const open = (job: Job) => navigate(job.type === 'report'
    ? `/lanzamientos/${job.params.launch}?tab=informe`
    : job.type === 'batch' ? `/comparar?configs=${job.params.configs?.join(',')}&trabajo=${job.id}`
    : job.type === 'grid' ? `/comparar?modo=rejilla&trabajo=${job.id}`
    : `/resolver?instancia=${job.params.instance}&config=${job.params.config}&semilla=${job.params.seed}&trabajo=${job.id}`)

  const columns: Column<Job>[] = [
    { key: 'status', header: 'Estado', render: (job) => <span className={`font-medium ${STATUS[job.status].className}`}>{STATUS[job.status].label}</span> },
    { key: 'what', header: 'Trabajo', render: (job) => job.type === 'grid' ? (
      <span><span className="font-medium text-heading">Rejilla sobre {job.params.base}</span>
        <span className="text-muted"> · {Object.values(job.params.factors ?? {}).reduce((total, levels) => total * levels.length, 1)} combinaciones · {job.params.instance_count} instancias × {job.params.seeds} semillas</span></span>
    ) : job.type === 'batch' ? (
      <span><span className="font-medium text-heading">Comparar {job.params.configs?.join(', ')}</span>
        <span className="text-muted"> · {job.params.instance_count} instancias × {job.params.seeds} semillas</span></span>
    ) : job.type === 'report' ? (
      <span><span className="font-medium text-heading">Informe</span>
        <span className="text-muted"> · lanzamiento {launchDate(job.params.launch ?? '')}</span></span>
    ) : (
      <span><span className="font-medium text-heading">Resolver {instanceShort(job.params.instance)}</span>
        <span className="text-muted"> · {job.params.config} · semilla {job.params.seed}</span></span>) },
    { key: 'progress', header: 'Progreso', render: progressText },
    { key: 'started', header: 'Inicio', render: (job) => new Date(job.started_at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) },
    { key: 'duration', header: 'Duración', numeric: true, render: elapsed },
    { key: 'result', header: 'Resultado', numeric: true, render: (job) =>
      job.type === 'report' && job.result ? `${job.result.files?.length ?? 0} archivos`
        : (job.type === 'batch' || job.type === 'grid') && job.result ? `${job.result.completed} corridas${job.result.failed ? ` · ${job.result.failed} fallidas` : ''}`
        : job.result ? `${fixed(job.result.fitness)} (${signedPercent(job.result.gap)})` : job.error ? <span className="text-bad">{job.error.slice(0, 60)}</span> : '—' },
    { key: 'actions', header: '', render: (job) => (
      <span className="flex justify-end gap-3 text-xs font-medium" onClick={(event) => event.stopPropagation()}>
        {job.status === 'running' && (
          <button type="button" className="text-bad hover:underline"
            onClick={() => postJson(`/api/jobs/${job.id}/cancel`).finally(refreshJobs)}>Detener</button>
        )}
        {job.launch_id && job.status === 'done' && job.type === 'report' && (
          <Link to={`/lanzamientos/${job.launch_id}?tab=informe`} className="text-primary hover:underline">Ver el informe</Link>
        )}
        {job.launch_id && job.status === 'done' && job.type !== 'report' && (
          <Link to={`/lanzamientos/${job.launch_id}`} className="text-primary hover:underline">Lanzamiento {launchDate(job.launch_id)}</Link>
        )}
      </span>) },
  ]

  return (
    <>
      <PageHeader title="Trabajos" objective="Las ejecuciones en curso y terminadas; siguen aunque cambies de página" />
      {jobs.length === 0 ? (
        <EmptyState title="Aún no hay trabajos" action={
          <Link to="/resolver" className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-contrast hover:bg-primary-hover">
            Resolver una instancia
          </Link>}>
          Cada vez que resuelves una instancia se crea un trabajo; aquí puedes seguirlo, detenerlo y abrir su resultado.
        </EmptyState>
      ) : (
        <DataTable rows={jobs} columns={columns} rowKey={(job) => job.id} onRowClick={open} />
      )}
    </>
  )
}
