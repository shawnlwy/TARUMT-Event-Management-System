/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useState } from 'react'
import { getApiError } from '../utils/apiError'
import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../context/useAuth'
import Skeleton from '../components/ui/Skeleton'

export function SessionStatus() {
  const { loading, error, retrySession, clearSession } = useAuth()

  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  async function endSession() {
    setSigningOut(true)
    setLogoutError('')
    try {
      await clearSession()
    } catch (error) {
      setLogoutError(getApiError(error))
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <main className="setup-page">
      <h1>TAR UMT EMS</h1>

      {loading ? (
        <Skeleton label="Verifying your session..." />
      ) : (
        <>
          <p role="alert">{error}</p>

          <button className="account-button" onClick={retrySession}>
            Try Again
          </button>

          <button
            className="account-button secondary"
            onClick={endSession}
            disabled={signingOut}
          >
            {signingOut ? 'Signing out...' : 'Sign Out'}
          </button>
          {logoutError && <p role="alert">{logoutError}</p>}
        </>
      )}
    </main>
  )
}

function ProtectedRoute() {
  const { loading, error, isAuthenticated } = useAuth()

  if (loading || error) {
    return <SessionStatus />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

export default ProtectedRoute
