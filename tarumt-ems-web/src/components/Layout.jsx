import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { getErrorMessage } from '../api/client'
import { useAuth } from '../context/useAuth'
import StatusBadge from './StatusBadge'

export default function Layout({ children, toast, onDismissToast }) {
  const { user, isAdmin, isOrganizer, login, logout } = useAuth()
  const [showLogin, setShowLogin] = useState(false)
  const [email, setEmail] = useState('organizer@tarumt.edu.my')
  const [password, setPassword] = useState('password123')
  const [loginError, setLoginError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoginError('')
    setSubmitting(true)
    try {
      await login(email, password)
      setShowLogin(false)
    } catch (err) {
      setLoginError(getErrorMessage(err, 'Login failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            <NavLink to="/" className="brand">
              <span className="brand-badge">TARUMT</span>
              <span>EMS</span>
            </NavLink>
            <nav className="nav-links">
              <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Events
              </NavLink>
              <NavLink to="/calendar" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Calendar
              </NavLink>
              {isOrganizer && !isAdmin && (
                <>
                  <NavLink to="/organizer" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                    My Events
                  </NavLink>
                  <NavLink to="/series" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                    Event Series
                  </NavLink>
                </>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  Admin Console
                </NavLink>
              )}
            </nav>
          </div>

          <div className="nav-user">
            {user ? (
              <>
                <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{user.full_name}</div>
                  <StatusBadge status={user.role?.name || 'user'} />
                </div>
                <button className="btn btn-secondary btn-sm" onClick={logout}>
                  Logout
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setShowLogin(true)}>
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">{children}</main>

      {toast && (
        <div className={`toast alert ${toast.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <span>{toast.message}</span>
            <button className="btn btn-ghost btn-sm" onClick={onDismissToast}>
              ✕
            </button>
          </div>
        </div>
      )}

      {showLogin && (
        <div className="modal-backdrop" onClick={() => setShowLogin(false)}>
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Sign In to TARUMT EMS</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowLogin(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleLogin}>
              <div className="modal-body">
                {loginError && <div className="alert alert-error">{loginError}</div>}
                <div className="actions-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEmail('organizer@tarumt.edu.my')
                      setPassword('password123')
                    }}
                  >
                    Fill Organizer
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEmail('admin@tarumt.edu.my')
                      setPassword('password123')
                    }}
                  >
                    Fill Admin
                  </button>
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Password</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowLogin(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
