import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useAppData } from '../shared/appDataContext'
import { CommandPalette } from './CommandPalette'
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

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** Menú agrupado por usos, con el indicador de trabajos en curso. */
function Navigation({ running, onNavigate }: { running: number; onNavigate?: () => void }) {
  return (
    <nav aria-label="Principal" className="flex-1 overflow-y-auto px-3 pb-4">
      {NAVIGATION.map((group) => (
        <div key={group.label} className="mt-4 first:mt-1">
          <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{group.label}</div>
          {group.items.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={onNavigate}
              className={({ isActive }) => `flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm ${
                isActive ? 'bg-surface-active font-semibold text-primary' : 'text-body hover:bg-surface-hover'}`}>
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
  )
}

function SearchButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label="Buscar (Ctrl+K)"
      className={compact ? 'rounded-lg border border-line px-2.5 py-1.5 text-sm text-body hover:bg-surface-hover'
        : 'mx-3 mb-2 flex items-center justify-between rounded-lg border border-line px-2.5 py-1.5 text-sm text-muted hover:border-primary hover:text-heading'}>
      <span>⌕ Buscar{compact ? '' : '…'}</span>
      {!compact && <kbd className="rounded border border-line px-1 text-[10px] font-medium text-subtle">{isMac ? '⌘' : 'Ctrl'} K</kbd>}
    </button>
  )
}

/** Armazón de la aplicación: menú lateral (o superior en pantallas estrechas), búsqueda y contenido de la página. */
export function AppShell() {
  const [theme, setTheme] = useState(storedTheme)
  const [search, setSearch] = useState(false)
  const [menu, setMenu] = useState(false)
  const { jobs, meta } = useAppData()
  const location = useLocation()
  const running = jobs.filter((job) => job.status === 'running').length

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* almacenamiento no disponible */
    }
  }, [theme])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearch((value) => !value)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // El menú desplegable se cierra al cambiar de página
  useEffect(() => setMenu(false), [location.pathname])

  const themeButton = (
    <button type="button" onClick={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
      className="text-xs font-medium text-muted hover:text-primary">
      {theme === 'dark' ? '☀ Tema claro' : '☾ Tema oscuro'}
    </button>
  )
  const brand = (
    <NavLink to="/" className="flex items-center gap-2.5">
      <img src="/logo.png" alt="" className="h-8 w-8 rounded-full" />
      <span className="text-[15px] font-semibold text-heading">SBRPGenetic</span>
    </NavLink>
  )

  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <div className="px-5 py-5">{brand}</div>
        <SearchButton onClick={() => setSearch(true)} />
        <Navigation running={running} />
        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          {themeButton}
          {meta?.commit && <span className="text-[11px] text-subtle" title="Versión del código">{meta.commit}</span>}
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-line bg-surface md:hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          {brand}
          <div className="flex items-center gap-2">
            <SearchButton compact onClick={() => setSearch(true)} />
            <button type="button" onClick={() => setMenu((value) => !value)} aria-expanded={menu} aria-controls="mobile-menu"
              className="rounded-lg border border-line px-2.5 py-1.5 text-sm text-body hover:bg-surface-hover">
              {menu ? '✕ Cerrar' : `☰ Menú${running ? ` · ${running}` : ''}`}
            </button>
          </div>
        </div>
        {menu && (
          <div id="mobile-menu" className="border-t border-line pb-3">
            <Navigation running={running} onNavigate={() => setMenu(false)} />
            <div className="px-5">{themeButton}</div>
          </div>
        )}
      </header>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
      <CommandPalette open={search} onClose={() => setSearch(false)} />
    </div>
  )
}
