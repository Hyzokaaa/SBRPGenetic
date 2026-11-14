export interface NavItem {
  to: string
  label: string
  objective: string
  phase?: number
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

/** Menú agrupado por los tres usos de la aplicación (docs/ui/propuesta-ui.md). */
export const NAVIGATION: NavGroup[] = [
  {
    label: 'Evaluar',
    items: [
      { to: '/', label: 'Panorama', objective: '¿Qué tan bueno es el algoritmo hoy?' },
      { to: '/lanzamientos', label: 'Lanzamientos', objective: 'Revisar un lanzamiento guardado y sacar su informe', phase: 5 },
    ],
  },
  {
    label: 'Ejecutar',
    items: [
      { to: '/resolver', label: 'Resolver', objective: 'Resolver una instancia y ver cómo evoluciona', phase: 4 },
      { to: '/comparar', label: 'Comparar', objective: 'Comparar configuraciones con rigor estadístico', phase: 6 },
      { to: '/trabajos', label: 'Trabajos', objective: 'Seguir las ejecuciones en curso y terminadas', phase: 4 },
    ],
  },
  {
    label: 'Entender',
    items: [
      { to: '/instancias', label: 'Instancias', objective: 'Conocer las instancias y cómo nos va en cada una', phase: 5 },
      { to: '/configuraciones', label: 'Configuraciones', objective: 'Qué es cada configuración y qué tal funciona', phase: 5 },
      { to: '/operadores', label: 'Operadores', objective: 'Ver qué hace un operador sobre dos soluciones', phase: 6 },
      { to: '/metodologia', label: 'Metodología', objective: 'Cómo funciona el algoritmo y de dónde vienen los datos', phase: 6 },
    ],
  },
]
