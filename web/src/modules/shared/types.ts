export interface Meta {
  recommended_config: string
  canonical_launch: string | null
  operator_labels: Record<string, string>
  read_only: boolean
  commit: string | null
}

export type InstanceStatus = 'optimal' | 'best_known' | 'new_best' | 'above' | 'unknown'

export interface OverviewInstance {
  name: string
  number: number
  stops: number
  students: number
  capacity: number
  w: number
  best: number
  mean: number
  best_known: number
  gap: number | null
  optimal: boolean
  status: InstanceStatus
}

export interface Reference {
  name: string
  instances: number
  better: number
  equal: number
  worse: number
  mean_difference: number
  p_value: number
}

export interface GapDistribution {
  w: number
  n: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  mean: number
}

export interface Overview {
  config: string
  launch: { id: string; started: string | null; instances: number; seeds: number; runs: number }
  quality: {
    gap_mean: number
    gap_median: number
    gap_mean_of_runs: number
    reach_best_known: number
    new_best: number
    optimal_reached: number
    optimal_total: number
    time_mean: number
    feasible: number
  }
  references: Reference[]
  instances: OverviewInstance[]
  gap_by_w: GapDistribution[]
}

export interface InstanceSummary {
  name: string
  number: number
  stops: number
  students: number
  capacity: number
  w: number
  best_known: number | null
  optimal: boolean
}

export interface InstanceGeometry {
  name: string
  number: number
  capacity: number
  w: number
  school: [number, number]
  stops: { id: number; x: number; y: number }[]
  students: [number, number][]
  best_known: number | null
  optimal: boolean
  best_known_source: string | null
}

export interface ConfigSummary {
  name: string
  number: number
  recommended: boolean
  algorithm: string
  population: number
  max_iter: number
  description: { assignment: string; search: string; improvement: string | null; budget: string; portfolio: string[] }
}

export type JobStatus = 'running' | 'done' | 'failed' | 'cancelled'

export interface JobResult {
  launch_id: string
  fitness: number
  gap: number | null
  best_known: number | null
  feasible: boolean
  assignment: string | null
  assignment_changes: number
  time: number
}

export interface Job {
  id: string
  type: 'solve'
  params: { instance: string; config: string; seed: number; overrides: Record<string, number> }
  status: JobStatus
  created_at: string
  started_at: string
  finished_at: string | null
  progress: { phases_total?: number; max_iter?: number; phase?: number; generation?: number; best?: number | null; step?: number }
  launch_id: string | null
  error: string | null
  result: JobResult | null
}

export interface ProgressEvent {
  step: number
  phase: number
  generation: number
  best: number | null
  population_best: number | null
  mean: number | null
  feasible: number
  diversity: number
}

export interface BestSolution {
  fitness: number
  phase: number
  routes: number[][]
  loads: Record<string, number>
  final?: boolean
}

export interface JobSnapshot {
  job: Job
  labels: string[]
  phases: { phase: number; label: string | null }[]
  progress: ProgressEvent[]
  best: BestSolution | null
  seq: number
}
