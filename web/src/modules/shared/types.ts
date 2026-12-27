export interface Meta {
  recommended_config: string
  grid_base_config: string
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

/** Resultado de una configuración en una instancia (mejor y media de las semillas). */
export interface InstanceResult {
  best: number | null
  mean: number | null
  gap: number | null
  runs: number
  time: number | null
  status: InstanceStatus
}

export interface InstanceRow extends InstanceSummary, InstanceResult {
  source: string | null
}

export interface InstanceList {
  config: string
  launch: string | null
  instances: InstanceRow[]
}

export interface InstanceLaunchResult extends InstanceResult {
  launch: string
  config: string
  gap_mean: number | null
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
  fleet: number
  walk_distance: number
  references: Record<'lower_bound' | 'mip' | 'grasp_vnd' | 'exact_2014' | 'pals_2020' | 'hill_climbing_2020' | 'hils_2025'
    | 'hils_2025_bae' | 'grasp_ils_2026' | 'eda_2016', number | null>
}

export interface InstanceDetail extends InstanceGeometry {
  results: InstanceLaunchResult[]
}

export interface ConfigSummary {
  name: string
  number: number
  recommended: boolean
  algorithm: string
  population: number
  max_iter: number
  description: { assignment: string; search: string; improvement: string | null; budget: string; portfolio: string[] }
  result: (Quality & { launch: string; seeds: number }) | null
}

export interface ConfigDetail extends ConfigSummary {
  json: Record<string, unknown>
  base: string
  differences: { key: string; value: unknown; base: unknown }[]
  results: (Quality & { launch: string; seeds: number })[]
}

/** Calidad de una configuración en un lanzamiento (src/analysis/report.quality). */
export interface Quality {
  config: string
  instances: number
  runs: number
  gap_mean: number | null
  gap_median: number | null
  gap_mean_of_runs: number | null
  reach_best_known: number
  new_best: number
  optimal_reached: number
  optimal_total: number
  time_mean: number | null
  feasible: number | null
}

export type LaunchType = 'batch' | 'grid' | 'solve'

export interface LaunchInfo {
  id: string
  type: LaunchType
  started: string | null
  finished: string | null
  status: string
  configs: string[]
  config_count: number
  instances: number
  seeds: number
  runs: number
  feasible: number | null
  source: 'web' | 'console'
  job_id: string | null
  commit: string | null
  dirty: boolean | null
  report: string[]
}

export interface Distribution {
  n: number
  min: number | null
  q1: number | null
  median: number | null
  q3: number | null
  max: number | null
  mean: number | null
}

export interface LaunchDetail extends LaunchInfo {
  quality: (Quality & { references: Reference[] })[]
  gap_by_config: (Distribution & { config: string })[]
}

export interface PairComparison {
  config: string
  versus: string
  instances: number
  better: number
  equal: number
  worse: number
  mean_difference: number | null
  p_value: number | null
  p_holm: number | null
}

export interface ComparisonInstance {
  name: string
  number: number
  stops: number
  students: number
  w: number
  best_known: number | null
  optimal: boolean
  results: Record<string, InstanceResult>
}

export interface LaunchComparison {
  configs: string[]
  pairs: PairComparison[]
  instances: ComparisonInstance[]
}

export interface GridRow {
  position: number
  config: string
  levels: Record<string, string>
  mean_rank: number | null
  p_holm: number | null
  gap_mean: number | null
  gap_median: number | null
  gap_best: number | null
  gap_worst: number | null
  runs: number
  time_mean: number | null
}

export interface GridEffect {
  level: string
  gap_mean: number | null
  best_combination: number | null
  mean_rank: number | null
  time_mean: number | null
}

export interface GridAnalysis {
  factors: string[]
  combinations: number
  instances: number
  runs: number
  friedman: { statistic: number | null; p_value: number | null; blocks: number }
  ranking: GridRow[]
  effects: Record<string, GridEffect[]>
}

export interface GridInteraction {
  rows: string
  columns: string
  row_levels: string[]
  column_levels: string[]
  values: (number | null)[][]
}

export interface RunRow {
  config: string
  instance: string
  run: number
  seed: number | null
  value: number | null
  best_known: number | null
  gap: number | null
  execution_time: number | null
  feasible: boolean
  assignment: string | null
  assignment_changes: number | null
}

export interface RunPage {
  total: number
  offset: number
  limit: number
  rows: RunRow[]
}

export interface RunDetail {
  launch: string
  config: string
  instance: string
  run: number
  seed: number | null
  value: number | null
  iteration: number | null
  execution_time: number | null
  stop_reason: string | null
  stop_iteration: number | null
  feasible: boolean
  violations: string | null
  assignment: string | null
  assignment_changes: number
  routes: number[][]
  loads: Record<string, number>
  has_config: boolean
  revalidation: { available: true; value: number; violations: string[] } | { available: false; message: string }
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
  type: 'solve' | 'report' | 'batch' | 'grid'
  params: {
    instance: string; config: string; seed: number; overrides: Record<string, number>
    operators?: Record<string, string>; launch?: string
    configs?: string[]; instances?: string[] | null; instance_count?: number; seeds?: number; workers?: number
    base?: string; factors?: Record<string, string[]>; population?: number; max_iter?: number
  }
  status: JobStatus
  created_at: string
  started_at: string
  finished_at: string | null
  progress: {
    phases_total?: number; max_iter?: number; phase?: number; generation?: number; best?: number | null; step?: number
    done?: number; total?: number; elapsed?: number; remaining?: number
  }
  launch_id: string | null
  error: string | null
  result: (JobResult & { files?: string[]; completed?: number; failed?: number }) | null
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

export interface BatchEstimate {
  runs: number
  instances: number
  per_config: { config: string; launch: string | null; seconds: number | null }[]
  workers: number
  cpu_count: number | null
  seconds: number | null
  seconds_known: number | null
}

export interface OperatorFamilies {
  families: Record<string, { name: string; label: string }[]>
  defaults: Record<string, string>
}

/** Solución descrita por el laboratorio: rutas (identificadores de parada), distancia y restricciones. */
export interface LabSolution {
  value: number
  routes: number[][]
  feasible: boolean
  violations: string[]
}

export type EdgeOrigin = 'A' | 'B' | 'AB' | 'nueva'
export type LabEdge = [number, number, EdgeOrigin]

export interface LabPopulation {
  loads: Record<string, number>
  individuals: (LabSolution & { index: number })[]
}

export interface LabChild extends LabSolution {
  edges: LabEdge[]
  counts: Record<EdgeOrigin, number>
  change: number | null
  better_than_both: boolean
  inheritance: number
}

export interface LabCrossover {
  operator: string
  parents: [LabSolution, LabSolution]
  raw: [LabChild, LabChild]
  repaired: [LabChild, LabChild]
}

export interface LabMutation {
  operator: string
  parent: LabSolution
  result: LabSolution
  edges: LabEdge[]
  new: number
  removed: number
  steps: { step: number; value: number; feasible: boolean }[]
}

export interface ReferenceInfo {
  key: string
  name: string
  authors: string
  detail: string
  used: boolean
  instances: number
}

export interface References {
  instances: number
  optimal: number
  best_known_sources: Record<string, number>
  references: ReferenceInfo[]
}
