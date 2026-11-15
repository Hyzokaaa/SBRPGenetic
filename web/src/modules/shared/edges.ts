import type { EdgeOrigin } from './types'

/** Trazo de cada tipo de arista según su origen (laboratorio de operadores). */
export const EDGE_STYLES: Record<EdgeOrigin, { color: string; dash?: string; width: number }> = {
  A: { color: '#2a78d6', width: 4 },
  B: { color: '#eb6834', dash: '10 6', width: 4 },
  AB: { color: 'var(--th-subtle)', width: 3 },
  nueva: { color: '#1baf7a', dash: '3 5', width: 4 },
}

export const EDGE_LABELS: Record<EdgeOrigin, string> = {
  A: 'Del padre A', B: 'Del padre B', AB: 'Común a ambos', nueva: 'Nueva',
}
