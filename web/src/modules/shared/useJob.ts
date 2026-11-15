import { useEffect, useRef, useState } from 'react'
import { getJson } from './api'
import type { BestSolution, Job, JobSnapshot, ProgressEvent } from './types'

interface JobEvent {
  seq: number
  type: 'start' | 'phase' | 'progress' | 'best' | 'done' | 'error'
  data: Record<string, unknown>
}

export interface LiveJob {
  job: Job | null
  labels: string[]
  phases: { phase: number; label: string | null }[]
  progress: ProgressEvent[]
  best: BestSolution | null
  error: string | null
}

const EMPTY: LiveJob = { job: null, labels: [], phases: [], progress: [], best: null, error: null }

/**
 * Sigue un trabajo: carga su estado completo y escucha sus eventos por WebSocket desde el último recibido
 * (una recarga o una reconexión no pierden eventos). Cuando el trabajo termina, recarga el estado final.
 */
export function useJob(jobId: string | null): LiveJob {
  const [live, setLive] = useState<LiveJob>(EMPTY)
  const seq = useRef(0)

  useEffect(() => {
    if (!jobId) {
      setLive(EMPTY)
      return
    }
    let active = true
    let socket: WebSocket | null = null
    let retry: ReturnType<typeof setTimeout> | null = null

    const refresh = () =>
      getJson<JobSnapshot>(`/api/jobs/${jobId}`)
        .then((snapshot) => {
          if (!active) return null
          seq.current = snapshot.seq
          setLive({ job: snapshot.job, labels: snapshot.labels, phases: snapshot.phases, progress: snapshot.progress,
            best: snapshot.best, error: null })
          return snapshot
        })
        .catch((reason: Error) => active && setLive((current) => ({ ...current, error: reason.message })))

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
      socket = new WebSocket(`${protocol}://${window.location.host}/api/jobs/${jobId}/events?since=${seq.current}`)
      socket.onmessage = (message) => {
        const event = JSON.parse(message.data) as JobEvent
        seq.current = event.seq
        setLive((current) => {
          switch (event.type) {
            case 'start':
              return { ...current, labels: (event.data.labels as string[]) ?? current.labels }
            case 'phase':
              return { ...current, phases: [...current.phases, event.data as LiveJob['phases'][number]] }
            case 'progress':
              return { ...current, progress: [...current.progress, event.data as unknown as ProgressEvent] }
            case 'best':
              return { ...current, best: event.data as unknown as BestSolution }
            default:
              return current
          }
        })
        if (event.type === 'done' || event.type === 'error') void refresh()
      }
      socket.onclose = (closing) => {
        // Cierre normal: el trabajo terminó. Si no, se reintenta (reconexión sin perder eventos gracias a since)
        if (active && closing.code !== 1000 && closing.code !== 4404) retry = setTimeout(connect, 1500)
      }
    }

    void refresh().then((snapshot) => {
      if (active && snapshot && snapshot.job.status === 'running') connect()
    })
    return () => {
      active = false
      if (retry) clearTimeout(retry)
      socket?.close()
    }
  }, [jobId])

  return live
}
