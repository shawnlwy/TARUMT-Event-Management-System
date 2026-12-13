/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../context/useAuth'
import { homeFor } from '../lib/roles'
import { SessionStatus } from './ProtectedRoute'

function GuestRoute() {
  const { loading, error, isAuthenticated, user } = useAuth()

  if (loading || error) {
    return <SessionStatus />
  }

  if (isAuthenticated) {
    return <Navigate to={homeFor(user)} replace />
  }

  return <Outlet />
}

export default GuestRoute
