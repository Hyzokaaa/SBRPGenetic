import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { getJson } from '../shared/api'
import { instanceShort, launchDate } from '../shared/format'
import type { ConfigSummary, InstanceList, LaunchInfo } from '../shared/types'
import { NAVIGATION } from './navigation'

interface Command {
  group: string
  label: string
  hint: string
  to: string
}

/** Texto en minúsculas y sin tildes, para buscar sin preocuparse de ellas. */
const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const KINDS: Record<string, string> = { batch: 'evaluación', grid: 'rejilla', solve: 'resolver' }

/**
 * Paleta de comandos (Ctrl+K): busca páginas, instancias, configuraciones y lanzamientos y va a ellos con el teclado.
 * Los datos se cargan la primera vez que se abre.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [data, setData] = useState<Command[] | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    requestAnimationFrame(() => input.current?.focus())
    if (data) return
    Promise.all([
      getJson<InstanceList>('/api/instances').catch(() => null),
      getJson<ConfigSummary[]>('/api/configs').catch(() => null),
      getJson<LaunchInfo[]>('/api/launches').catch(() => null),
    ]).then(([instances, configs, launches]) => setData([
      ...(instances?.instances ?? []).map((item) => ({ group: 'Instancias', label: instanceShort(item.name),
        hint: `${item.stops} paradas · ${item.students} estudiantes · w ${item.w} · ${item.name}`, to: `/instancias/${item.name}` })),
      ...(configs ?? []).map((item) => ({ group: 'Configuraciones', label: item.name + (item.recommended ? ' (recomendada)' : ''),
        hint: `${item.description.assignment} → ${item.description.search}`, to: `/configuraciones/${item.name}` })),
      ...(launches ?? []).map((item) => ({ group: 'Lanzamientos', label: `Lanzamiento ${launchDate(item.id)}`,
        hint: `${KINDS[item.type] ?? item.type} · ${item.type === 'grid' ? `${item.config_count} combinaciones` : item.configs.join(', ')}`,
        to: `/lanzamientos/${item.id}` })),
    ]))
  }, [open, data])

  const pages: Command[] = useMemo(() => NAVIGATION.flatMap((group) =>
    group.items.map((item) => ({ group: 'Páginas', label: item.label, hint: item.objective, to: item.to }))), [])
  const results = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    const all = [...pages, ...(data ?? [])]
    if (!words.length) return all.filter((item) => item.group === 'Páginas')
    return all.filter((item) => {
      const text = normalize(`${item.label} ${item.hint} ${item.group}`)
      return words.every((word) => text.includes(word))
    }).slice(0, 40)
  }, [query, data, pages])

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  if (!open) return null
  const go = (command: Command | undefined) => {
    if (!command) return
    onClose()
    navigate(command.to)
  }
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => Math.min(results.length - 1, value + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(0, value - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(results[active])
    } else if (event.key === 'Escape') {
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Buscar" onMouseDown={(event) => event.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
        <input ref={input} value={query} onKeyDown={onKeyDown}
          onChange={(event) => { setQuery(event.target.value); setActive(0) }}
          role="combobox" aria-expanded="true" aria-controls="command-results" aria-activedescendant={`command-${active}`}
          placeholder="Busca una página, instancia (inst54), configuración o lanzamiento…"
          className="w-full border-b border-line bg-surface px-4 py-3.5 text-[15px] text-heading outline-none placeholder:text-subtle" />
        <ul ref={list} id="command-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted">{data ? 'Sin resultados.' : 'Cargando…'}</li>
          )}
          {results.map((item, index) => (
            <li key={`${item.group}-${item.to}`} id={`command-${index}`} role="option" aria-selected={index === active}
              onMouseEnter={() => setActive(index)} onClick={() => go(item)}
              className={`flex cursor-pointer items-baseline gap-3 rounded-lg px-3 py-2 ${index === active ? 'bg-surface-active' : ''}`}>
              <span className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-subtle">{item.group}</span>
              <span className="min-w-0">
                <span className={`block text-sm font-medium ${index === active ? 'text-primary' : 'text-heading'}`}>{item.label}</span>
                <span className="block truncate text-xs text-muted">{item.hint}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-2 text-[11px] text-subtle">↑ ↓ para moverte · Intro para abrir · Esc para cerrar</p>
      </div>
    </div>
  )
}
