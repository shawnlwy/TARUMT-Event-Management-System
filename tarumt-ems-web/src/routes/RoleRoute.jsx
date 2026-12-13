/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../context/useAuth'

function RoleRoute({ allowedRoles }) {
  const { role, isAuthenticated } = useAuth()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to="/403" replace />
  }

  return <Outlet />
}

export default RoleRoute
