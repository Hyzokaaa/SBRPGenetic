import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { getJson } from './api'
import { AppDataContext } from './appDataContext'
import type { Job, Meta } from './types'

/**
 * Datos compartidos por toda la aplicación: /api/meta (nombres legibles, modo de solo lectura) y la lista de
 * trabajos, que se refresca cada 2 s mientras haya alguno en curso y cada 15 s si no.
 */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])

  const refreshJobs = useCallback(() => {
    getJson<Job[]>('/api/jobs').then(setJobs).catch(() => {})
  }, [])

  useEffect(() => {
    getJson<Meta>('/api/meta').then(setMeta).catch(() => {})
  }, [])

  const running = jobs.some((job) => job.status === 'running')
  useEffect(() => {
    refreshJobs()
    const timer = setInterval(refreshJobs, running ? 2000 : 15000)
    return () => clearInterval(timer)
  }, [refreshJobs, running])

  return <AppDataContext.Provider value={{ meta, jobs, refreshJobs }}>{children}</AppDataContext.Provider>
}
