import { Info } from '../shared/components/Info'
import { percent, pValue } from '../shared/format'
import type { Reference } from '../shared/types'

/** Barra apilada al 100 % por trabajo anterior: instancias en que somos mejores, iguales o peores. */
export function ReferenceBars({ references }: { references: Reference[] }) {
  return (
    <section aria-label="Frente a los trabajos anteriores" className="rounded-xl border border-line-soft bg-surface p-4">
      <h2 className="mb-3 text-sm font-semibold text-heading">Frente a los trabajos anteriores</h2>
      <div className="space-y-4">
        {references.map((reference) => {
          const segments = [
            { label: 'mejor', count: reference.better, className: 'bg-good-fill text-white' },
            { label: 'igual', count: reference.equal, className: 'bg-neutral-soft text-body' },
            { label: 'peor', count: reference.worse, className: 'bg-bad-fill text-white' },
          ]
          const better = reference.mean_difference < 0
          return (
            <div key={reference.name}>
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-heading">{reference.name}</span>
                <span className={`flex items-center gap-1.5 font-semibold ${better ? 'text-good' : 'text-bad'}`}>
                  {better ? '▼' : '▲'} {percent(Math.abs(reference.mean_difference))} {better ? 'mejor' : 'peor'} de media
                  <Info
                    text={`Diferencia media de distancia frente a ${reference.name}, comparando el mejor resultado de las semillas en ${reference.instances} instancias. Prueba de rangos con signo de Wilcoxon: ${pValue(reference.p_value)} (por debajo de 0.05 la diferencia es significativa).`}
                  />
                </span>
              </div>
              <div
                className="flex h-7 overflow-hidden rounded-md text-xs font-semibold"
                role="img"
                aria-label={`${reference.better} instancias mejor, ${reference.equal} igual y ${reference.worse} peor que ${reference.name}`}
              >
                {segments
                  .filter((segment) => segment.count > 0)
                  .map((segment) => (
                    <div
                      key={segment.label}
                      className={`flex items-center justify-center whitespace-nowrap px-1 ${segment.className}`}
                      style={{ width: `${(segment.count / reference.instances) * 100}%` }}
                    >
                      {segment.count} {segment.count / reference.instances > 0.12 ? segment.label : ''}
                    </div>
                  ))}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-muted">Número de instancias en que nuestra solución es más corta, igual o más larga.</p>
    </section>
  )
}
