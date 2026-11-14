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

/** Carga un recurso de la API con estados de carga y error, y una función para reintentar. */
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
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
