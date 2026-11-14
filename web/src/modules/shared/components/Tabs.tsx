import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'

export interface Tab {
  id: string
  label: string
  content: ReactNode
}

/** Pestañas con la pestaña activa en la URL (?tab=), para poder enlazarlas y recargar sin perderla. */
export function Tabs({ tabs, param = 'tab' }: { tabs: Tab[]; param?: string }) {
  const [params, setParams] = useSearchParams()
  const active = tabs.find((tab) => tab.id === params.get(param)) ?? tabs[0]
  return (
    <div>
      <div role="tablist" className="flex gap-1 border-b border-line">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === active.id}
            onClick={() => {
              const next = new URLSearchParams(params)
              next.set(param, tab.id)
              setParams(next, { replace: true })
            }}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              tab.id === active.id ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-heading'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="pt-4">
        {active.content}
      </div>
    </div>
  )
}
