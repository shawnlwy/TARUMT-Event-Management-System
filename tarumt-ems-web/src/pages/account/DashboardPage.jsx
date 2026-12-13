/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { Navigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { homeFor } from '../../lib/roles'

export default function DashboardPage() {
  const { user } = useAuth()
  return <Navigate to={homeFor(user)} replace />
}
