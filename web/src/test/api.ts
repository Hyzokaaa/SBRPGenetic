import { vi } from 'vitest'

type Handler = unknown | ((body: unknown, url: URL) => unknown)

/**
 * Simula la API: cada clave es «MÉTODO /ruta» (sin la consulta) y su valor, la respuesta JSON o una función que la
 * calcula a partir del cuerpo. Devuelve el espía de fetch para comprobar las peticiones.
 */
export function mockApi(routes: Record<string, Handler>) {
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const method = (init?.method ?? 'GET').toUpperCase()
    const key = `${method} ${url.pathname}`
    if (!(key in routes)) return new Response(JSON.stringify({ detail: `Sin simular: ${key}` }), { status: 404 })
    const handler = routes[key]
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    const value = typeof handler === 'function' ? (handler as (body: unknown, url: URL) => unknown)(body, url) : handler
    return new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

/** Cuerpo JSON de la última petición con cuerpo (POST) a una ruta. */
export function lastBody(spy: ReturnType<typeof mockApi>, path: string) {
  const call = [...spy.mock.calls].reverse()
    .find(([input, init]) => init?.body && new URL(String(input), 'http://localhost').pathname === path)
  return call?.[1]?.body ? JSON.parse(String(call[1].body)) : undefined
}

/** Geometría pequeña de una instancia: escuela en el origen y cuatro paradas. */
export const GEOMETRY = {
  name: 'inst1-1s5-25-c25-w5', number: 1, capacity: 25, w: 5, fleet: 4, walk_distance: 5, school: [0, 0],
  stops: [{ id: 1, x: 10, y: 0 }, { id: 2, x: 10, y: 10 }, { id: 3, x: 0, y: 10 }, { id: 4, x: -10, y: 0 }],
  students: [[9, 1], [11, 9]], best_known: 40, optimal: true, best_known_source: 'mip',
  references: { lower_bound: 40, mip: 40, grasp_vnd: 40, exact_2014: 40, pals_2020: 40, hill_climbing_2020: 41, hils_2025: 40,
    hils_2025_bae: 40, grasp_ils_2026: 42, eda_2016: 39 },
}
