/** Formato de números: punto decimal, como el artículo, la tesis, el informe y los CSV. */
const number = (value: number, decimals: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

export const percent = (value: number | null | undefined, decimals = 2) =>
  value == null ? '—' : `${number(value * 100, decimals)} %`

export const signedPercent = (value: number | null | undefined, decimals = 2) => {
  if (value == null) return '—'
  // Sin signo si se redondea a cero (evita «−0.00 %»)
  const rounded = Number((value * 100).toFixed(decimals))
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${number(Math.abs(rounded), decimals)} %`
}

export const fixed = (value: number | null | undefined, decimals = 2) => (value == null ? '—' : number(value, decimals))

export const integer = (value: number | null | undefined) => (value == null ? '—' : value.toLocaleString('en-US'))

export const pValue = (value: number | null | undefined) =>
  value == null ? '—' : value < 0.001 ? 'p < 0.001' : `p = ${number(value, 3)}`

/** Fecha de un lanzamiento (carpeta 20261113_202621) en formato legible. */
export const launchDate = (id: string) => {
  const match = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/.exec(id)
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : id
}

/** Nombre corto de una instancia: inst54-7s20-100-c50-w20 → inst54. */
export const instanceShort = (name: string) => name.split('-')[0]

/** Duración aproximada legible: 45 s, 12 min, 2 h 5 min. */
export const duration = (seconds: number | null | undefined) => {
  if (seconds == null) return '—'
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
}
