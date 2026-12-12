import { useEffect, useRef, useState } from 'react'

import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { dashboardSections, pendingModules } from '../lib/emsModules'

import { useAuth } from '../context/useAuth'
import { useUi } from '../context/useUi'
import { getApiError } from '../utils/apiError'

import '../styles/account.css'

const logos = import.meta.glob(
  '../assets/tarumt-ems-logo.{png,jpg,jpeg,webp,svg}',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
)

const logo = Object.values(logos)[0]

function AccountLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const personalAccount = ['/profile', '/change-password'].includes(pathname)
  const heading = personalAccount ? 'My Account'
    : pathname === '/dashboard' ? 'Dashboard'
    : pendingModules.find((module) => module.path === pathname)?.title
      || ({ '/admin/users': 'User Management', '/admin/audit-logs': 'Audit Log' })[pathname]
      || 'TAR UMT EMS'
  const { confirm, notify } = useUi()

  const { user, role, setUser, logout } = useAuth()

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return
    function outside(event) {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menuOpen])

  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')

  async function handleLogout() {
    if (signingOut) return
    setMenuOpen(false)
    triggerRef.current?.focus()

    if (
      !(await confirm({
        title: 'Sign out of your account?',
        message: 'You will need to sign in again to access your account.',
        confirmLabel: 'Sign Out',
        danger: true,
      }))
    )
      return

    setSigningOut(true)
    setError('')

    try {
      await logout()
      notify('Logout successful.')

      navigate('/login', {
        replace: true,
      })
    } catch (error) {
      setError(getApiError(error))
      setSigningOut(false)
    }
  }

  return (
    <div className="account-layout">
      <aside className="account-sidebar">
        <NavLink className="account-brand" to="/dashboard" aria-label="TAR UMT EMS home" end>
          {logo ? <img src={logo} alt="TAR UMT EMS" /> : 'TAR UMT EMS'}
        </NavLink>

        {personalAccount ? (
          <>
            <p className="account-nav-title">MY ACCOUNT</p>
            <nav className="account-navigation" aria-label="My Account">
              <NavLink to="/profile">My Profile</NavLink>
              <NavLink to="/change-password">Security</NavLink>
            </nav>
            <p className="account-nav-title account-section-title">OVERVIEW</p>
            <nav className="account-navigation" aria-label="Home">
              <NavLink to="/dashboard">Back to Dashboard</NavLink>
            </nav>
          </>
        ) : (
          <>
            <p className="account-nav-title">OVERVIEW</p>
            <nav className="account-navigation" aria-label="Overview">
              <NavLink to="/dashboard">Dashboard</NavLink>
            </nav>
            {dashboardSections(role).map(({ title, cards }) => (
              <div key={title}>
                <p className="account-nav-title account-section-title">{title.toUpperCase()}</p>
                <nav className="account-navigation" aria-label={title}>
                  {cards.flatMap(({ title: cardTitle, links }) => links.map(({ to, label }) => (
                    <NavLink key={to} to={to}>{to.startsWith('/admin/') ? cardTitle : label}</NavLink>
                  )))}
                </nav>
              </div>
            ))}
          </>
        )}
      </aside>

      <div className="account-main">
        <header className="account-header">
          <span>{heading}</span>

          <div className="account-menu" ref={menuRef}>
            <button
              type="button"
              className="account-header-user"
              ref={triggerRef}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? 'account-menu-panel' : undefined}
              aria-label="Account options"
              onClick={() => setMenuOpen((open) => !open)}
              disabled={signingOut}
            >
              <span className="account-header-avatar">
                {user.profile_photo_url ? (
                  <img src={user.profile_photo_url} alt="" />
                ) : (
                  user.full_name?.charAt(0).toUpperCase() || 'U'
                )}
              </span>
              <span className="account-header-identity">
                <strong>{user.full_name}</strong>
                <small>{role}</small>
              </span>
              <svg
                className="account-menu-chevron"
                viewBox="0 0 24 24"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {menuOpen && (
              <div className="account-menu-panel" id="account-menu-panel">
                <NavLink to="/profile" onClick={() => setMenuOpen(false)}>
                  My Account
                </NavLink>
                <button
                  type="button"
                  className="account-menu-signout"
                  onClick={handleLogout}
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="account-content">
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <Outlet context={{ user, setUser }} />
        </main>
      </div>
    </div>
  )
}

export default AccountLayout
