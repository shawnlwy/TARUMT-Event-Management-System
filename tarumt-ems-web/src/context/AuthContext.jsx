/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState, useSyncExternalStore } from 'react'

import { AuthContext } from './useAuth'
import { authApi } from '../api/authApi'

import {
  getToken,
  setToken,
  removeToken,
  subscribeAuth,
} from '../utils/authStorage'

import { getApiError } from '../utils/apiError'
import MfaRecoveryCodes from '../components/account/MfaRecoveryCodes'

function AuthProvider({ children }) {
  const token = useSyncExternalStore(subscribeAuth, getToken)

  const [session, setSession] = useState({
    token: null,
    user: null,
    error: '',
  })

  const [retryCount, setRetryCount] = useState(0)
  const [recoveryCodes, setRecoveryCodes] = useState(null)

  const sessionMatches = session.token === token

  const user = token && sessionMatches ? session.user : null

  const loading = Boolean(token && !sessionMatches)

  const error = token && sessionMatches ? session.error : ''

  useEffect(() => {
    if (!token) return

    let cancelled = false

    async function restoreSession() {
      try {
        const response = await authApi.getCurrentUser()

        if (cancelled || getToken() !== token) return

        const currentUser = response.data.user ?? response.data

        if (!currentUser?.id || !currentUser?.role?.name) {
          throw new Error('Invalid user response.')
        }

        setSession({
          token,
          user: currentUser,
          error: '',
        })
      } catch (error) {
        if (cancelled || getToken() !== token) return

        const status = error.response?.status

        if (status === 401 || status === 403) {
          removeToken(
            status === 401
              ? 'Your session has expired. Please sign in again.'
              : 'Your account is not available. Please contact an administrator.',
          )
          return
        }

        setSession({
          token,
          user: null,
          error: getApiError(error),
        })
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [token, retryCount])

  function finishLogin(response) {
    const newToken = response.data.session_id

    if (typeof newToken !== 'string' || !newToken) {
      throw new Error('Invalid login response.')
    }

    setToken(newToken)
    return response.data
  }

  async function login(credentials) {
    const response = await authApi.login(credentials)
    if (response.status === 202 && response.data.mfa_required === true) {
      return response.data
    }
    if (response.status !== 200) throw new Error('Invalid login response.')
    return finishLogin(response)
  }

  async function completeMfa(data) {
    const response = await authApi.completeMfa(data)
    if (response.status !== 200) throw new Error('Invalid MFA response.')
    const result = finishLogin(response)
    if (Array.isArray(result.recovery_codes) && result.recovery_codes.length) {
      setRecoveryCodes({ sessionId: result.session_id, codes: result.recovery_codes })
    }
    return result
  }

  async function logout() {
    const original = getToken()
    try {
      await authApi.logout()
    } catch (error) {
      if (error.response?.status !== 401) {
        throw error
      }
    }

    if (getToken() === original) removeToken()
  }

  async function clearSession() {
    await logout()
  }

  function setUser(updatedUser) {
    setSession((previous) => {
      if (previous.token !== getToken()) {
        return previous
      }

      return {
        ...previous,
        user: updatedUser,
      }
    })
  }

  function retrySession() {
    setSession({
      token: null,
      user: null,
      error: '',
    })

    setRetryCount((previous) => previous + 1)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        role: user?.role?.name ?? null,
        loading,
        error,
        isAuthenticated: Boolean(token && user),
        login,
        completeMfa,
        logout,
        setUser,
        clearSession,
        retrySession,
      }}
    >
      {recoveryCodes && recoveryCodes.sessionId === token ? (
        <MfaRecoveryCodes
          codes={recoveryCodes.codes}
          onContinue={() => setRecoveryCodes(null)}
        />
      ) : children}
    </AuthContext.Provider>
  )
}

export default AuthProvider
