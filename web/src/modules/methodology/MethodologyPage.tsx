import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useApi } from '../shared/api'
import { useAppData } from '../shared/appDataContext'
import { Badge } from '../shared/components/Controls'
import { DataTable } from '../shared/components/DataTable'
import { PageHeader } from '../shared/components/PageHeader'
import { ErrorState, Skeleton } from '../shared/components/States'
import { SOURCE_LABELS } from '../shared/labels'
import type { References } from '../shared/types'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 rounded-xl border border-line-soft bg-surface p-5">
      <h2 id={`${id}-title`} className="mb-3 text-base font-semibold text-heading">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-body">{children}</div>
    </section>
  )
}

function FlowStep({ number, title, children, tone = 'neutral' }: { number: string; title: string; children: ReactNode; tone?: 'neutral' | 'primary' }) {
  return (
    <li className={`relative rounded-xl border p-4 ${tone === 'primary' ? 'border-primary/40 bg-surface-active' : 'border-line-soft bg-surface'}`}>
      <p className="text-xs font-semibold text-muted">{number}</p>
      <p className="mt-0.5 font-semibold text-heading">{title}</p>
      <div className="mt-1 text-xs leading-relaxed text-body">{children}</div>
    </li>
  )
}

const GLOSSARY: [string, string][] = [
  ['Reparto (asignación)', 'A qué parada va cada estudiante. Cada heurística de reparto da uno distinto; el algoritmo recomendado los usa como punto de partida y los reajusta a la vez que las rutas.'],
  ['Portafolio de repartos', 'Varias heurísticas de reparto usadas en la misma ejecución: mezcladas en la población inicial (algoritmo híbrido) o una tras otra, conservando la mejor solución de todas.'],
  ['Corrida', 'Una ejecución del algoritmo en una instancia con una semilla.'],
  ['Semilla', 'Número que fija el azar de una corrida: con la misma semilla, el mismo código y la misma configuración se obtiene exactamente el mismo resultado.'],
  ['Lanzamiento', 'Un conjunto de corridas guardado en results/<fecha_hora>, con su manifiesto (código, configuraciones, instancias y semillas) y su summary.csv.'],
  ['Configuración', 'Los operadores y parámetros del algoritmo (config<N>.json).'],
  ['Rejilla', 'Lanzamiento que prueba todas las combinaciones de varios operadores con las mismas semillas para compararlas.'],
  ['Mejor conocido', 'El menor valor publicado para la instancia (MIP, GRASP+VND, método exacto, PALS o la tesis de Pérez Pérez).'],
  ['Óptimo probado', 'Mejor conocido que se sabe óptimo: lo demostró el MIP o el método exacto, o coincide con una cota inferior.'],
  ['Gap', 'Cuánto más larga es nuestra solución que el mejor conocido, en porcentaje. 0 % lo iguala; negativo lo mejora.'],
  ['Factible', 'Solución que cumple todas las restricciones: capacidad, flota, cada estudiante recogido y rutas que salen y vuelven a la escuela.'],
]

export function MethodologyPage() {
  const { meta } = useAppData()
  const references = useApi<References>('/api/references')
  const recommended = meta?.recommended_config ?? 'config19'

  return (
    <>
      <PageHeader title="Metodología" objective="Cómo funciona el algoritmo, de dónde salen las instancias y las referencias, y cómo se mide la calidad" />
      <nav aria-label="En esta página" className="mb-4 flex flex-wrap gap-2 text-sm">
        {[['problema', 'El problema'], ['algoritmo', 'El algoritmo'], ['instancias', 'Las instancias'], ['referencias', 'Referencias'],
          ['medida', 'Cómo se mide'], ['glosario', 'Glosario']].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-body hover:text-primary">{label}</a>
        ))}
      </nav>

      <div className="space-y-4">
        <Section id="problema" title="El problema: rutas escolares con selección de paradas">
          <p>
            Hay una escuela, un conjunto de paradas posibles y los estudiantes, cada uno en su casa. Hay que decidir <strong>a qué
            parada camina cada estudiante</strong> y <strong>qué rutas hacen los autobuses</strong> para recogerlos, de forma que la
            distancia total recorrida por los autobuses sea la mínima. Es el problema de Schittekat et al. (2013).
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Cada estudiante va a una parada que esté a una distancia a pie <strong>w</strong> o menos de su casa.</li>
            <li>Cada ruta sale de la escuela, pasa por varias paradas y vuelve a la escuela (circuito cerrado); se cuentan la ida y la vuelta.</li>
            <li>Cada parada con estudiantes se visita una sola vez, y un autobús no lleva más estudiantes que su capacidad <strong>C</strong>.</li>
            <li>Hay como mucho <strong>v</strong> autobuses, uno por ruta (en estas instancias v es igual al número de paradas, así que no llega a limitar).</li>
            <li>Las distancias son euclídeas. Las paradas sin estudiantes no se visitan.</li>
          </ul>
        </Section>

        <Section id="algoritmo" title={`El algoritmo (configuración recomendada: ${recommended})`}>
          <p>
            Es un <strong>algoritmo genético híbrido</strong> que decide a la vez qué paradas se visitan, qué rutas se hacen y a qué
            parada va cada estudiante. Mantiene una población pequeña de soluciones ya optimizadas: cada hijo pasa por
            una <strong>búsqueda local</strong> completa antes de entrar en ella, así que el cruce combina siempre buenas soluciones.
          </p>
          <ol className="grid gap-3 lg:grid-cols-4">
            <FlowStep number="Paso 1" title="Población inicial">
              12 soluciones con rutas por vecino más cercano a partir de 4 repartos: parada más cercana a la escuela y «mínimas paradas»
              con tres pesos (llenar pocas paradas, más o menos cerca de la escuela). Cada una se mejora hasta su óptimo local.
            </FlowStep>
            <FlowStep number="Paso 2" title="Cruce" tone="primary">
              Dos padres elegidos por torneo dan un hijo que hereda autobuses completos de uno y de otro, con las paradas que visitan. Si
              algún estudiante se queda sin sitio, se repara.
            </FlowStep>
            <FlowStep number="Paso 3" title="Búsqueda local">
              Cierra, abre, sustituye, mueve o intercambia paradas y fusiona rutas mientras la distancia baje. Un flujo máximo reparte
              a los estudiantes tras cada cambio, sin pasar de w ni de la capacidad.
            </FlowStep>
            <FlowStep number="Paso 4" title="Relevo">
              Si el hijo no repite a otra solución, entra en la población y sale la peor. Una generación son 12 hijos; termina tras 10
              generaciones sin mejorar o al llegar a 50.
            </FlowStep>
          </ol>
          <p className="text-xs text-muted">
            Las demás configuraciones fijan el reparto antes de buscar las rutas y, como mucho, lo mejoran después. Sus operadores se
            pueden ver en acción en <Link to="/operadores" className="text-primary hover:underline">Operadores</Link>;{' '}
            cada configuración se describe en <Link to={`/configuraciones/${recommended}`} className="text-primary hover:underline">Configuraciones</Link>.
          </p>
        </Section>

        <Section id="instancias" title="Las instancias">
          <p>
            Las 120 instancias de Schittekat et al. (2013) (las 112 del artículo más 8 grandes de la tesis de Pérez Pérez, 2020). Varían
            en número de paradas (5 a 80), estudiantes (25 a 1600), capacidad del autobús (25 o 50) y distancia máxima a pie (5, 10, 20
            o 40). Cuanto mayor es w, más paradas puede usar cada estudiante y más importa el reparto.
          </p>
          <p>Se pueden explorar una a una, con su mapa y nuestros resultados, en <Link to="/instancias" className="text-primary hover:underline">Instancias</Link>.</p>
        </Section>

        <Section id="referencias" title="Referencias: con qué nos comparamos">
          {references.loading ? <Skeleton className="h-48" /> : references.error || !references.data ? (
            <ErrorState message={references.error?.message ?? 'Respuesta vacía.'} onRetry={references.retry} />
          ) : (
            <>
              <DataTable rows={references.data.references} rowKey={(row) => row.key} columns={[
                { key: 'name', header: 'Trabajo', render: (row) => (
                  <span><span className="font-medium text-heading">{row.name}</span>
                    {!row.used && <span className="ml-1.5"><Badge>no se usa</Badge></span>}
                    <span className="block text-xs text-muted">{row.authors}</span></span>) },
                { key: 'detail', header: 'Qué es', render: (row) => <span className="text-xs">{row.detail}</span> },
                { key: 'instances', header: 'Instancias', numeric: true, render: (row) => row.instances },
              ]} />
              <p>
                El <strong>mejor conocido</strong> de cada instancia es el menor de los valores usados ({references.data.optimal} de las{' '}
                {references.data.instances} tienen el óptimo probado). Procede de:{' '}
                {Object.entries(references.data.best_known_sources).sort(([, a], [, b]) => b - a)
                  .map(([source, count]) => `${SOURCE_LABELS[source] ?? (source === 'lower_bound' ? 'una cota inferior entera' : source)} (${count})`).join(', ')}.
                Los valores están en <code>data/instances/best_known.csv</code>.
              </p>
            </>
          )}
        </Section>

        <Section id="medida" title="Cómo se mide la calidad">
          <ul className="list-disc space-y-1.5 pl-5">
            <li><strong>Gap</strong> = nuestra distancia ÷ mejor conocido − 1. Se usa el gap para que instancias de tamaños distintos pesen igual.</li>
            <li>Cada instancia se resuelve con <strong>varias semillas</strong> (10 o 20 en las evaluaciones de las 120 instancias); se informa el mejor resultado (como en los trabajos anteriores) y también la media.</li>
            <li>Dos valores se consideran <strong>iguales</strong> si difieren menos de un 0.05 % (los valores publicados tienen 2 decimales). Un resultado menor es un <strong>nuevo mejor conocido</strong>, y se comprueba que no baje de la cota inferior publicada.</li>
            <li>Frente a un trabajo anterior o entre dos configuraciones, la <strong>prueba de rangos con signo de Wilcoxon</strong> dice si la diferencia es significativa; con varias comparaciones, el p-valor se ajusta por <strong>Holm</strong>.</li>
            <li>En las rejillas de operadores, la <strong>prueba de Friedman</strong> compara todas las combinaciones dentro de cada bloque (misma instancia y semilla) y la prueba post hoc con Holm señala cuáles no difieren de la mejor (Demšar, 2006; Derrac et al., 2011).</li>
            <li>Cada corrida guarda su semilla y el manifiesto del lanzamiento guarda el código usado, así que cualquier resultado se puede <strong>reproducir</strong> exactamente.</li>
          </ul>
        </Section>

        <Section id="glosario" title="Glosario">
          <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            {GLOSSARY.map(([term, definition]) => (
              <div key={term}>
                <dt className="font-semibold text-heading">{term}</dt>
                <dd className="text-body">{definition}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
    </>
  )
}
