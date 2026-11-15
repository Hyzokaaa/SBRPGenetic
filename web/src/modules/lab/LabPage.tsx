import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError, postJson, useApi } from '../shared/api'
import { Field, Segmented } from '../shared/components/Controls'
import { DataTable, type Column } from '../shared/components/DataTable'
import { EdgeLegend, EdgeMap } from '../shared/components/EdgeMap'
import { KpiCard } from '../shared/components/KpiCard'
import { PageHeader } from '../shared/components/PageHeader'
import { RouteMap } from '../shared/components/RouteMap'
import { EmptyState, ErrorState, Skeleton } from '../shared/components/States'
import { Tabs } from '../shared/components/Tabs'
import { fixed, instanceShort, percent, signedPercent } from '../shared/format'
import { buttonClass, fieldClass } from '../shared/styles'
import type { InstanceGeometry, InstanceList, LabChild, LabCrossover, LabMutation, LabPopulation, OperatorFamilies } from '../shared/types'

const DEFAULT_INSTANCE = 'inst54-7s20-100-c50-w20'

function OperatorSelect({ label, family, value, onChange, operators }: {
  label: string
  family: string
  value: string
  onChange: (value: string) => void
  operators: OperatorFamilies | null
}) {
  return (
    <Field label={label}>
      <select className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {(operators?.families[family] ?? []).map((item) => <option key={item.name} value={item.name}>{item.label}</option>)}
      </select>
    </Field>
  )
}

function Seed({ value, onChange, label = 'Semilla del operador' }: { value: number; onChange: (value: number) => void; label?: string }) {
  return (
    <Field label={label}>
      <input type="number" min={0} className={`${fieldClass} w-24`} value={value}
        onChange={(event) => onChange(Math.max(0, Number(event.target.value) || 0))} />
    </Field>
  )
}

function Violations({ solution }: { solution: { feasible: boolean; violations: string[] } }) {
  return solution.feasible ? <span className="text-good">✓ Factible</span>
    : <span className="text-bad" title={solution.violations.join('; ')}>✕ {solution.violations.length} {solution.violations.length === 1 ? 'restricción rota' : 'restricciones rotas'}</span>
}

interface ChildRow extends LabChild { index: number; own: string }

const childColumns: Column<ChildRow>[] = [
  { key: 'child', header: 'Hijo', render: (row) => <span className="font-medium text-heading">{row.index + 1} (parte de {row.own})</span> },
  { key: 'value', header: 'Distancia', numeric: true, render: (row) => fixed(row.value) },
  { key: 'change', header: 'Frente a su padre', numeric: true, render: (row) => (
    <span className={row.change != null && row.change < 0 ? 'text-good' : ''}>{signedPercent(row.change)}</span>) },
  { key: 'better', header: 'Mejor que ambos', render: (row) => (row.better_than_both ? <span className="font-medium text-good">Sí</span> : 'No') },
  { key: 'inheritance', header: 'Hereda del otro padre', numeric: true, render: (row) => percent(row.inheritance, 0) },
  { key: 'edges', header: 'Aristas A / B / comunes / nuevas', numeric: true,
    render: (row) => `${row.counts.A} / ${row.counts.B} / ${row.counts.AB} / ${row.counts.nueva}` },
  { key: 'routes', header: 'Rutas', numeric: true, render: (row) => row.routes.length },
  { key: 'feasible', header: 'Restricciones', render: (row) => <Violations solution={row} /> },
]

export function LabPage() {
  const [params, setParams] = useSearchParams()
  const operators = useApi<OperatorFamilies>('/api/operators')
  const instances = useApi<InstanceList>('/api/instances')
  const defaults = operators.data?.defaults ?? {}
  // Parámetros de la población en la URL: la población es determinista y se puede enlazar
  const population = {
    instance: params.get('instancia') ?? DEFAULT_INSTANCE,
    assignment: params.get('reparto') ?? defaults.assignment ?? 'H_STUDENT_TO_CLOSEST_STOP_STRATEGY',
    route_generator: params.get('rutas') ?? defaults.route_generator ?? 'RANDOM_ROUTE_GENERATION_STRATEGY',
    size: Number(params.get('tam') ?? 20),
    seed: Number(params.get('semilla') ?? 1),
  }
  const [draft, setDraft] = useState(population)
  const generated = params.has('instancia')
  const key = JSON.stringify(population)
  const [data, setData] = useState<{ key: string; value: LabPopulation } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const geometry = useApi<InstanceGeometry>(generated ? `/api/instances/${population.instance}` : null)
  const a = Math.min(Number(params.get('a') ?? 0), population.size - 1)
  const b = Math.min(Number(params.get('b') ?? 1), population.size - 1)

  const [crossoverOperator, setCrossoverOperator] = useState<string | null>(null)
  const [crossoverSeed, setCrossoverSeed] = useState(1)
  const [crossover, setCrossover] = useState<{ key: string; value: LabCrossover } | null>(null)
  const [stage, setStage] = useState<'repaired' | 'raw'>('repaired')
  const [mutationOperator, setMutationOperator] = useState<string | null>(null)
  const [mutationSeed, setMutationSeed] = useState(1)
  const [times, setTimes] = useState(1)
  const [mutation, setMutation] = useState<{ key: string; value: LabMutation } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!generated) return
    let active = true
    setLoadError(null)
    postJson<LabPopulation>('/api/lab/population', JSON.parse(key))
      .then((value) => active && setData({ key, value }))
      .catch((reason: ApiError) => active && setLoadError(reason.message))
    return () => {
      active = false
    }
  }, [generated, key, attempt])

  const generate = () => {
    setLoadError(null)
    setCrossover(null)
    setMutation(null)
    const next = new URLSearchParams({ instancia: draft.instance, reparto: draft.assignment, rutas: draft.route_generator,
      tam: String(draft.size), semilla: String(draft.seed) })
    setParams(next)
  }
  const choose = (name: 'a' | 'b', value: number) => {
    const next = new URLSearchParams(params)
    next.set(name, String(value))
    setParams(next, { replace: true })
  }
  const pairKey = `${key}|${a}|${b}`
  const applyCrossover = () => {
    setError(null)
    postJson<LabCrossover>('/api/lab/crossover', { population, a, b, operator: crossoverOperator ?? defaults.crossover, seed: crossoverSeed })
      .then((value) => setCrossover({ key: pairKey, value }))
      .catch((reason: ApiError) => setError(reason.message))
  }
  const applyMutation = () => {
    setError(null)
    postJson<LabMutation>('/api/lab/mutation', { population, a, operator: mutationOperator ?? defaults.mutation, times, seed: mutationSeed })
      .then((value) => setMutation({ key: `${key}|${a}`, value }))
      .catch((reason: ApiError) => setError(reason.message))
  }

  const individuals = data?.key === key ? data.value.individuals : []
  const loads = data?.key === key ? data.value.loads : {}
  const parentA = individuals[a]
  const parentB = individuals[b]
  const cross = crossover?.key === pairKey ? crossover.value : null
  const mutated = mutation?.key === `${key}|${a}` ? mutation.value : null
  const children = cross ? cross[stage] : null

  return (
    <>
      <PageHeader title="Operadores" objective="Qué hace cada operador sobre dos soluciones: qué hereda el hijo, cuánto cambia la distancia y qué corrige la reparación" />
      <section className="mb-4 rounded-xl border border-line-soft bg-surface p-4" aria-label="Población">
        <h2 className="mb-3 text-sm font-semibold text-heading">1. Población inicial</h2>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Instancia">
            <select className={fieldClass} value={draft.instance} onChange={(event) => setDraft({ ...draft, instance: event.target.value })}>
              {(instances.data?.instances ?? []).map((item) => (
                <option key={item.name} value={item.name}>{instanceShort(item.name)} · {item.stops} paradas · {item.students} estudiantes · w {item.w}</option>
              ))}
            </select>
          </Field>
          <OperatorSelect label="Reparto" family="assignment" operators={operators.data} value={draft.assignment}
            onChange={(value) => setDraft({ ...draft, assignment: value })} />
          <OperatorSelect label="Rutas iniciales" family="route_generator" operators={operators.data} value={draft.route_generator}
            onChange={(value) => setDraft({ ...draft, route_generator: value })} />
          <Field label="Individuos">
            <input type="number" min={2} max={200} className={`${fieldClass} w-24`} value={draft.size}
              onChange={(event) => setDraft({ ...draft, size: Math.max(2, Math.min(200, Number(event.target.value) || 2)) })} />
          </Field>
          <Seed label="Semilla" value={draft.seed} onChange={(value) => setDraft({ ...draft, seed: value })} />
          <button type="button" className={buttonClass.primary} onClick={generate} disabled={!operators.data}>Generar población</button>
        </div>
        <p className="mt-2 text-xs text-muted">Con los mismos parámetros se obtiene siempre la misma población; los individuos infactibles se reparan, como en el algoritmo.</p>
      </section>

      {!generated ? (
        <EmptyState title="Genera una población para empezar">
          Después elige dos padres y aplícales un cruce, o muta el padre A, para ver qué hace cada operador.
        </EmptyState>
      ) : loadError ? <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
        : !parentA || !parentB || !geometry.data ? <Skeleton className="h-96" /> : (
          <div className="space-y-4">
            <section className="rounded-xl border border-line-soft bg-surface p-4" aria-label="Padres">
              <div className="mb-3 flex flex-wrap items-end gap-3">
                <h2 className="mr-auto text-sm font-semibold text-heading">2. Padres</h2>
                {(['a', 'b'] as const).map((name) => (
                  <Field key={name} label={`Padre ${name.toUpperCase()}`}>
                    <select className={fieldClass} value={name === 'a' ? a : b} onChange={(event) => choose(name, Number(event.target.value))}>
                      {individuals.map((item) => (
                        <option key={item.index} value={item.index}>#{item.index} · {fixed(item.value)} · {item.routes.length} rutas</option>
                      ))}
                    </select>
                  </Field>
                ))}
              </div>
              {a === b && <p className="mb-2 text-xs text-muted">A y B son el mismo individuo: un cruce que respete lo común debería devolver el mismo padre.</p>}
              <div className="grid gap-4 md:grid-cols-2">
                {[parentA, parentB].map((parent, index) => (
                  <div key={index}>
                    <p className="mb-1 text-sm font-medium text-heading">Padre {index ? 'B' : 'A'} · #{parent.index} · {fixed(parent.value)}</p>
                    <RouteMap instance={geometry.data!} routes={parent.routes} loads={loads} height={340} />
                  </div>
                ))}
              </div>
            </section>

            {error && <ErrorState message={error} />}
            <Tabs tabs={[
              { id: 'cruce', label: 'Cruce y reparación', content: (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <OperatorSelect label="Operador de cruce" family="crossover" operators={operators.data}
                      value={crossoverOperator ?? defaults.crossover ?? ''} onChange={setCrossoverOperator} />
                    <Seed value={crossoverSeed} onChange={setCrossoverSeed} />
                    <button type="button" className={buttonClass.primary} onClick={applyCrossover}>Aplicar cruce</button>
                    {cross && (
                      <Segmented label="Hijos" value={stage} onChange={setStage} options={[
                        { value: 'repaired', label: 'Después de reparar' }, { value: 'raw', label: 'Antes de reparar' }]} />
                    )}
                  </div>
                  {!children ? <p className="text-sm text-muted">Elige un operador y pulsa «Aplicar cruce»: verás los dos hijos antes y después de la reparación.</p> : (
                    <>
                      <div className="grid gap-4 md:grid-cols-2">
                        {children.map((child, index) => (
                          <div key={index} className="rounded-xl border border-line-soft bg-surface p-3">
                            <p className="mb-1 flex flex-wrap justify-between gap-2 text-sm">
                              <span className="font-medium text-heading">Hijo {index + 1} (parte de {index ? 'B' : 'A'}) · {fixed(child.value)}</span>
                              <Violations solution={child} />
                            </p>
                            <EdgeMap instance={geometry.data!} edges={child.edges} loads={loads} height={340}
                              label={`Aristas del hijo ${index + 1} según el padre del que proceden`} />
                          </div>
                        ))}
                      </div>
                      <EdgeLegend />
                      <DataTable rows={children.map((child, index) => ({ ...child, index, own: index ? 'B' : 'A' }))}
                        columns={childColumns} rowKey={(row) => String(row.index)} />
                      {stage === 'raw' && children.some((child) => !child.feasible) && (
                        <p className="text-xs text-muted">Antes de reparar se ve lo que el cruce rompe por sí solo: {[...new Set(children.flatMap((child) => child.violations))].join('; ')}.</p>
                      )}
                    </>
                  )}
                </div>) },
              { id: 'mutacion', label: 'Mutación', content: (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <OperatorSelect label="Operador de mutación" family="mutation" operators={operators.data}
                      value={mutationOperator ?? defaults.mutation ?? ''} onChange={setMutationOperator} />
                    <Field label="Aplicaciones">
                      <input type="number" min={1} max={100} className={`${fieldClass} w-24`} value={times}
                        onChange={(event) => setTimes(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} />
                    </Field>
                    <Seed value={mutationSeed} onChange={setMutationSeed} />
                    <button type="button" className={buttonClass.primary} onClick={applyMutation}>Mutar el padre A</button>
                  </div>
                  {!mutated ? <p className="text-sm text-muted">Elige un operador y pulsa «Mutar el padre A»: verás qué aristas conserva y cuáles crea.</p> : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <KpiCard label="Distancia" value={fixed(mutated.result.value)}
                          detail={<>{signedPercent(mutated.result.value / mutated.parent.value - 1)} frente al padre A ({fixed(mutated.parent.value)})</>} />
                        <KpiCard label="Aristas nuevas" value={mutated.new} />
                        <KpiCard label="Aristas eliminadas" value={mutated.removed} />
                        <KpiCard label="Restricciones" value={<span className="block text-base leading-snug"><Violations solution={mutated.result} /></span>}
                          detail={`${mutated.result.routes.length} rutas`} />
                      </div>
                      <div className="grid gap-4 lg:grid-cols-5">
                        <div className="rounded-xl border border-line-soft bg-surface p-3 lg:col-span-3">
                          <EdgeMap instance={geometry.data!} edges={mutated.edges} loads={loads}
                            label="Aristas del padre A mutado: conservadas y nuevas" />
                          <EdgeLegend kinds={['AB', 'nueva']} labels={{ AB: 'Conservada del padre A', nueva: 'Nueva' }} />
                        </div>
                        <div className="lg:col-span-2">
                          <DataTable rows={mutated.steps} rowKey={(row) => String(row.step)} columns={[
                            { key: 'step', header: 'Aplicación', numeric: true, render: (row) => row.step },
                            { key: 'value', header: 'Distancia', numeric: true, render: (row) => fixed(row.value) },
                            { key: 'feasible', header: 'Factible', render: (row) => (row.feasible ? 'Sí' : <span className="text-bad">No</span>) },
                          ]} />
                        </div>
                      </div>
                    </>
                  )}
                </div>) },
            ]} />
          </div>
        )}
    </>
  )
}
