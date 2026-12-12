/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Sends signed-out users to the login page.
 */

import { Spinner } from 'react-bootstrap'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="app-loading">
        <Spinner animation="border" variant="light" />
      </div>
    )
  }
  if (!user) {
    const target = `${location.pathname}${location.search}`
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(target)}`}
        replace
        state={{ from: target }}
      />
    )
  }

  return <Outlet />
}
