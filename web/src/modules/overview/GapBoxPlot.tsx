import { BoxPlot } from '../shared/components/BoxPlot'
import type { GapDistribution } from '../shared/types'
import { wColor } from './colors'

/** Diagrama de caja del gap por distancia a pie. */
export function GapBoxPlot({ groups }: { groups: GapDistribution[] }) {
  return (
    <BoxPlot label="Diagrama de caja del gap sobre el mejor conocido según la distancia a pie"
      groups={groups.map((group) => ({ ...group, key: String(group.w), label: `w = ${group.w}`,
        sublabel: `${group.n} inst.`, color: wColor(group.w) }))} />
  )
}
