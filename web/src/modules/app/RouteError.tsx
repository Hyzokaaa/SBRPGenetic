import { Link, useRouteError } from 'react-router'
import { ErrorState } from '../shared/components/States'

/** Página de error del enrutador: un fallo inesperado muestra un mensaje claro en lugar de la pantalla técnica. */
export function RouteError() {
  const error = useRouteError() as Error | undefined
  return (
    <div className="mx-auto max-w-2xl p-8">
      <ErrorState message="Algo falló al mostrar esta página. Puedes recargarla o volver al Panorama."
        onRetry={() => window.location.reload()} detail={error?.stack ?? String(error)} />
      <Link to="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Volver al Panorama</Link>
    </div>
  )
}
