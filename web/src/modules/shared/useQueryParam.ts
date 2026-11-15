import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Un parámetro de la URL como estado (filtros, orden, página): se puede enlazar y sobrevive a una recarga.
 * Al cambiar un filtro se reinicia la paginación (?pagina).
 */
export function useQueryParam(key: string, fallback = ''): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams()
  const value = params.get(key) ?? fallback
  const update = useCallback((next: string) => {
    setParams((current) => {
      const copy = new URLSearchParams(current)
      if (next === '' || next === fallback) copy.delete(key)
      else copy.set(key, next)
      if (key !== 'pagina') copy.delete('pagina')
      return copy
    }, { replace: true })
  }, [key, fallback, setParams])
  return [value, update]
}

/** Orden de una tabla guardado en la URL (?orden=gap&desc=1). */
export function useSortParam(fallbackKey: string, fallbackDescending = false) {
  const [params, setParams] = useSearchParams()
  const sort = { key: params.get('orden') ?? fallbackKey, descending: params.has('orden') ? params.get('desc') === '1' : fallbackDescending }
  const setSort = useCallback((next: { key: string; descending: boolean }) => {
    setParams((current) => {
      const copy = new URLSearchParams(current)
      copy.set('orden', next.key)
      if (next.descending) copy.set('desc', '1')
      else copy.delete('desc')
      return copy
    }, { replace: true })
  }, [setParams])
  return [sort, setSort] as const
}
