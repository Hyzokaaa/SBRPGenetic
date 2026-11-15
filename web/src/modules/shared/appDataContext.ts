import { createContext, useContext } from 'react'
import type { Job, Meta } from './types'

export interface AppData {
  meta: Meta | null
  jobs: Job[]
  refreshJobs: () => void
}

export const AppDataContext = createContext<AppData>({ meta: null, jobs: [], refreshJobs: () => {} })

export const useAppData = () => useContext(AppDataContext)

/** Nombres legibles de los operadores (de /api/meta). */
export const useLabels = () => useAppData().meta?.operator_labels ?? {}
