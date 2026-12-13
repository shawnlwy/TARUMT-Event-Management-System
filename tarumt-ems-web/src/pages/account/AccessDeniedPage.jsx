/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useAuth } from '../../context/useAuth'
import { homeFor } from '../../lib/roles'
import ErrorPage from '../../components/ui/ErrorPage'

function AccessDeniedPage({ description }) {
  const { user } = useAuth()
  return <ErrorPage status={403} description={description} homeHref={homeFor(user)} />
}

export default AccessDeniedPage
