/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Sign-in shim for testing Module 4 (accounts belong to Module 1)
 * Purpose:  Holds the signed-in user for the whole app.
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import client, { bootstrapCsrfCookie } from '../api/client'

const AuthContext = createContext(null)

/**
 * Minimal session auth (login/logout/me) — a test shim for Module 4, not
 * Module 1 (Account Management). See AuthController's docblock on the API
 * side for why this exists.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [lockedMessage, setLockedMessage] = useState(null)

  useEffect(() => {
    client
      .get('/api/me')
      .then((res) => setUser(res.data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    function handleLocked(event) {
      setUser(null)
      setLockedMessage(event.detail ?? 'Your account no longer has access.')
    }

    window.addEventListener('account-locked', handleLocked)
    return () => window.removeEventListener('account-locked', handleLocked)
  }, [])

  const login = useCallback(async (email, password) => {
    await bootstrapCsrfCookie()
    const res = await client.post('/api/login', { email, password })
    setUser(res.data)
    setLockedMessage(null)
    return res.data
  }, [])

  const logout = useCallback(async () => {
    await client.post('/api/logout')
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, lockedMessage }}>
      {children}
    </AuthContext.Provider>
  )
}

/* The context + its hook are small enough to keep together; splitting into
 * a separate file for this one hook isn't worth the indirection here. */
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
