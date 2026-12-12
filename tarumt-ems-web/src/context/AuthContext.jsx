import { useEffect, useState } from 'react'
import api from '../api/client'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('ems_token')))

  useEffect(() => {
    const token = localStorage.getItem('ems_token')
    if (!token) return

    let active = true
    api
      .get('/user')
      .then(({ data }) => {
        if (active) setUser(data)
      })
      .catch(() => {
        localStorage.removeItem('ems_token')
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const login = async (email, password) => {
    const { data } = await api.post('/login', { email, password })
    localStorage.setItem('ems_token', data.token)
    setUser(data.user)
    return data.user
  }

  const logout = async () => {
    try {
      await api.post('/logout')
    } catch {
      // ignore if token already invalid
    } finally {
      localStorage.removeItem('ems_token')
      setUser(null)
    }
  }

  const roleName = user?.role?.name || null
  const isAdmin = roleName === 'admin'
  const isOrganizer = roleName === 'organizer' || isAdmin

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, roleName, isAdmin, isOrganizer }}>
      {children}
    </AuthContext.Provider>
  )
}
