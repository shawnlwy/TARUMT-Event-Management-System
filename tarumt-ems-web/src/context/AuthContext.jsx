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

  useEffect(() => {
    client
      .get('/api/me')
      .then((res) => setUser(res.data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email, password) => {
    await bootstrapCsrfCookie()
    const res = await client.post('/api/login', { email, password })
    setUser(res.data)
    return res.data
  }, [])

  const logout = useCallback(async () => {
    await client.post('/api/logout')
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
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
