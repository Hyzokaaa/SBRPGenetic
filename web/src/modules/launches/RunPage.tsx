import { useParams } from 'react-router'
import { useApi } from '../shared/api'
import { PageHeader } from '../shared/components/PageHeader'
import { ErrorState, Skeleton } from '../shared/components/States'
import { instanceShort, launchDate } from '../shared/format'
import type { LaunchInfo, RunDetail } from '../shared/types'
import { RunView } from './RunView'

/** Detalle de una corrida guardada: /lanzamientos/:launch/corridas/:config/:instance/:run */
export function RunPage() {
  const { launch = '', config = '', instance = '', run = '' } = useParams()
  const detail = useApi<RunDetail>(`/api/launches/${launch}/runs/${config}/${instance}/${run}`)
  const info = useApi<LaunchInfo>(`/api/launches/${launch}`)
  const base = `/lanzamientos/${launch}`
  const crumbs = [
    { label: 'Lanzamientos', to: '/lanzamientos' },
    { label: launchDate(launch), to: base },
    { label: config, to: `${base}?tab=corridas&config=${config}` },
    { label: instanceShort(instance), to: `${base}?tab=corridas&config=${config}&instancia=${instance}` },
    { label: `corrida ${run}` },
  ]
  return (
    <>
      <PageHeader title={`Corrida ${run} · ${instanceShort(instance)}`} crumbs={crumbs}
        objective={`${config} en ${instance}: la solución guardada, revalidada con el código actual`} />
      {detail.error ? <ErrorState message={detail.error.message} onRetry={detail.retry} />
        : detail.data && info.data ? <RunView run={detail.data} type={info.data.type} /> : <Skeleton className="h-96" />}
    </>
  )
}
