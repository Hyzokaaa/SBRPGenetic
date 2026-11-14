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
