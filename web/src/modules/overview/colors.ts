/** Color fijo por distancia máxima a pie (w), en el mismo orden en todas las gráficas. */
export const W_COLORS: Record<number, string> = { 5: '#2a78d6', 10: '#1baf7a', 20: '#eda100', 40: '#eb6834' }
export const wColor = (w: number) => W_COLORS[w] ?? '#9a9890'
