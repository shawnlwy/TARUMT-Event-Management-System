/**
 * Contributors: TAN LI JUN
 */

import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { homeFor } from '../../lib/roles'
import ErrorPage from '../../components/ui/ErrorPage'

export default function RouteErrorPage() {
  const error = useRouteError()
  const { user, loading } = useAuth()
  const status = isRouteErrorResponse(error) ? error.status : 500
  // Do not display exception messages or stack traces in the UI.
  return <ErrorPage status={status} homeHref={loading ? '/dashboard' : homeFor(user)} />
}
