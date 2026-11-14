import { PageHeader } from '../shared/components/PageHeader'
import { EmptyState } from '../shared/components/States'
import type { NavItem } from './navigation'

/** Página aún no construida: dice qué hará y en qué fase del plan llega. */
export function PendingPage({ item }: { item: NavItem }) {
  return (
    <>
      <PageHeader title={item.label} objective={item.objective} />
      <EmptyState title="En construcción">
        Esta página llega en la fase {item.phase} del plan (docs/ui/propuesta-ui.md). Mientras tanto, esta función sigue
        disponible en la interfaz de Streamlit (<code>streamlit run app/ui/app.py</code>).
      </EmptyState>
    </>
  )
}
