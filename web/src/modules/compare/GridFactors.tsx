import { useApi } from '../shared/api'
import { useLabels } from '../shared/appDataContext'
import { Field, NumberInput } from '../shared/components/Controls'
import { operatorLabel } from '../shared/labels'
import { fieldClass } from '../shared/styles'
import type { ConfigDetail, ConfigSummary, OperatorFamilies } from '../shared/types'
import { GRID_FACTORS, type GridSettings } from './gridSettings'

/**
 * Formulario de la rejilla: configuración base, presupuesto de cada combinación y, por factor, los niveles que se
 * prueban. Un factor sin niveles elegidos queda como en la base.
 */
export function GridFactors({ settings, onChange, configs }: {
  settings: GridSettings
  onChange: (settings: GridSettings) => void
  configs: ConfigSummary[]
}) {
  const labels = useLabels()
  const operators = useApi<OperatorFamilies>('/api/operators')
  const base = useApi<ConfigDetail>(`/api/configs/${settings.base}`)
  const toggle = (key: string, name: string) => {
    const current = settings.factors[key] ?? []
    const next = current.includes(name) ? current.filter((item) => item !== name) : [...current, name]
    const factors = { ...settings.factors }
    if (next.length) factors[key] = next
    else delete factors[key]
    onChange({ ...settings, factors })
  }
  const baseValue = (key: string) => {
    const value = base.data?.json[key]
    if (key === 'stop_assign_strategy' && base.data?.json.stop_assign_portfolio) {
      return `portafolio de ${base.data.description.portfolio.length} repartos`
    }
    if (!value) return 'el de por defecto'
    return operatorLabel(typeof value === 'string' ? value : (value as { name: string }).name, labels)
  }
  const tournament = Number(base.data?.json.tournament_size ?? 0)
  // Los padres se eligen en torneos sucesivos sin repetir ganador, así que el último necesita rivales suficientes
  const minimum = Math.max(4, tournament + Number(base.data?.json.number_of_selected_solutions ?? 1) - 1)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Configuración base">
          <select className={fieldClass} value={settings.base} onChange={(event) => onChange({ ...settings, base: event.target.value })}>
            {configs.map((item) => <option key={item.name} value={item.name}>{item.name}{item.recommended ? ' · recomendada' : ''}</option>)}
          </select>
        </Field>
        <Field label="Población">
          <NumberInput min={minimum} max={1000} value={settings.population} onChange={(population) => onChange({ ...settings, population })} />
        </Field>
        <Field label="Generaciones">
          <NumberInput min={1} max={1000} value={settings.maxIter} onChange={(maxIter) => onChange({ ...settings, maxIter })} />
        </Field>
        <p className="pb-2 text-xs text-muted">
          Todas las combinaciones usan el mismo presupuesto y ninguna se detiene por estancamiento.
          {tournament > 0 && ` Con el torneo de ${tournament}, la población debe ser de al menos ${minimum}.`}
        </p>
      </div>
      <div className="divide-y divide-line-soft rounded-lg border border-line-soft">
        {GRID_FACTORS.map(([key, family, label]) => {
          const chosen = settings.factors[key] ?? []
          return (
            <div key={key} className="grid gap-2 p-3 md:grid-cols-[12rem_1fr]">
              <div>
                <p className="text-sm font-medium text-heading">{label}</p>
                <p className="text-xs text-muted">{chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'nivel' : 'niveles'}` : `fijo: ${baseValue(key)}`}</p>
              </div>
              <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
                {(operators.data?.families[family] ?? []).map((item) => {
                  const active = chosen.includes(item.name)
                  return (
                    <button key={item.name} type="button" aria-pressed={active} onClick={() => toggle(key, item.name)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${active
                        ? 'border-primary bg-surface-active text-primary' : 'border-line bg-surface text-body hover:text-heading'}`}>
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
