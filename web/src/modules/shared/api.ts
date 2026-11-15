import { useCallback, useEffect, useState } from 'react'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    let message = `Error ${response.status}`
    try {
      const body = await response.json()
      message = body.detail ?? message
    } catch {
      /* la respuesta no es JSON */
    }
    throw new ApiError(response.status, message)
  }
  return response.json() as Promise<T>
}

/** Carga un recurso de la API (path null = nada que cargar) con estados de carga y error, y para reintentar. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(path !== null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (path === null) {
      setData(null)
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    getJson<T>(path)
      .then((value) => active && setData(value))
      .catch((reason) => active && setError(reason instanceof ApiError ? reason : new ApiError(0, String(reason))))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [path, attempt])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])
  return { data, error, loading, retry }
}

/** Petición POST con JSON; los errores de validación de la API se convierten en un mensaje legible. */
export async function postJson<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(data.detail) ? data.detail.map((item: { msg: string }) => item.msg).join('; ') : data.detail
    throw new ApiError(response.status, detail ?? `Error ${response.status}`)
  }
  return data as T
}
