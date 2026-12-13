/**
 * Contributors: TAN LI JUN
 */

import { useAuth } from '../../context/useAuth'
import { homeFor } from '../../lib/roles'
import ErrorPage from '../../components/ui/ErrorPage'

export default function NotFoundPage() {
  const { user, loading } = useAuth()
  return <ErrorPage status={404} homeHref={loading ? '/dashboard' : homeFor(user)} />
}
