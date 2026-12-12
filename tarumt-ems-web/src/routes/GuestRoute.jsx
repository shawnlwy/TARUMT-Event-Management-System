import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../context/useAuth'
import { SessionStatus } from './ProtectedRoute'

function GuestRoute() {
  const { loading, error, isAuthenticated } = useAuth()

  if (loading || error) {
    return <SessionStatus />
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

export default GuestRoute
