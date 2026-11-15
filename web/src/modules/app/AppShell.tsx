import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAppData } from '../shared/appDataContext'
import { NAVIGATION } from './navigation'

const THEME_KEY = 'sbrp-theme'

function storedTheme(): 'light' | 'dark' {
  try {
    const value = localStorage.getItem(THEME_KEY)
    if (value === 'light' || value === 'dark') return value
  } catch {
    /* almacenamiento no disponible */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Armazón de la aplicación: menú lateral agrupado y contenido de la página. */
export function AppShell() {
  const [theme, setTheme] = useState(storedTheme)
  const { jobs, meta } = useAppData()
  const running = jobs.filter((job) => job.status === 'running').length

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* almacenamiento no disponible */
    }
  }, [theme])

  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <NavLink to="/" className="flex items-center gap-2.5 px-5 py-5">
          <img src="/logo.png" alt="" className="h-8 w-8 rounded-full" />
          <span className="text-[15px] font-semibold text-heading">SBRPGenetic</span>
        </NavLink>
        <nav aria-label="Principal" className="flex-1 overflow-y-auto px-3 pb-4">
          {NAVIGATION.map((group) => (
            <div key={group.label} className="mt-4 first:mt-1">
              <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{group.label}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm ${
                      isActive ? 'bg-surface-active font-semibold text-primary' : 'text-body hover:bg-surface-hover'
                    }`
                  }
                >
                  {item.label}
                  {item.to === '/trabajos' && running > 0 && (
                    <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-contrast"
                      aria-label={`${running} trabajos en curso`}>{running}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          <button
            type="button"
            onClick={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
            className="text-xs font-medium text-muted hover:text-primary"
          >
            {theme === 'dark' ? '☀ Tema claro' : '☾ Tema oscuro'}
          </button>
          {meta?.commit && <span className="text-[11px] text-subtle" title="Versión del código">{meta.commit}</span>}
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
