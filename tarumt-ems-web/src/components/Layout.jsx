import { useState } from 'react'
import { Button, Container, Nav, Navbar } from 'react-bootstrap'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import StatusChangeNotices from './StatusChangeNotices'
import { canAttend, canManage, homeFor, canHelpRun, roleOf } from '../lib/roles'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [expanded, setExpanded] = useState(false)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.bsTheme)
  const admin = roleOf(user) === 'admin'
  const nextTheme = theme === 'dark' ? 'light' : 'dark'

  function toggleTheme() {
    document.documentElement.dataset.bsTheme = nextTheme
    setTheme(nextTheme)
    try {
      localStorage.setItem('tarumt-ems-theme', nextTheme)
    } catch {
      // The current theme still works when storage is unavailable.
    }
  }

  async function handleLogout() {
    await logout()
    setExpanded(false)
    navigate('/login')
  }

  const links = [
    ...(admin ? [
      { to: '/admin/home', title: 'Home', icon: 'speedometer2' },
      { to: '/admin/event-planning', title: 'Event Approval', icon: 'calendar-check' },
      { to: '/venues', title: 'Venues', icon: 'geo-alt' },
      { to: '/venue-bookings', title: 'Venue Booking', icon: 'calendar-check' },
    ] : []),
    { to: '/events', title: 'Events', icon: 'calendar3' },
    ...(roleOf(user) === 'organizer' ? [{ to: '/organizer/planning', title: 'Event Planning', icon: 'calendar-plus' },
      { to: '/organizer/venues', title: 'Venue', icon: 'geo-alt' }] : []),
    ...(canAttend(user) ? [{ to: '/my/registrations', title: 'My registrations', icon: 'ticket-perforated' }] : []),
    ...(canManage(user) ? [{ to: '/organizer/events', title: admin ? 'All events' : 'My events', icon: 'clipboard-check' }] : []),
    ...(canManage(user) ? [{ to: '/organizer/analytics', title: 'Analytics', icon: 'graph-up' }] : []),
    ...(canHelpRun(user) ? [{ to: '/staff/events', title: 'Staff events', icon: 'people' }] : []),
    ...(user ? [{ to: '/feedback', title: 'Feedback', icon: 'chat-square-text' }, { to: '/profile', title: 'My Account', icon: 'person-circle' }] : []),
  ]

  return (
    <>
      <Navbar expand="xl" expanded={expanded} onToggle={setExpanded} className="app-topbar" aria-label="Main navigation">
        <Container fluid className="app-topbar-inner">
          <Navbar.Brand as={NavLink} to={homeFor(user)} onClick={() => setExpanded(false)} className="app-brand">
            <span className="app-brand-mark"><img src="/logo-icon.png" alt="" width="27" height="27" /></span>
            <span className="app-brand-wordmark">TARUMT<small>Event Management</small></span>
          </Navbar.Brand>

          <div className="app-topbar-mobile d-xl-none">
            <Button type="button" className="app-theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${nextTheme} mode`}>
              <i className={`bi bi-${nextTheme === 'light' ? 'sun' : 'moon-stars'}`} aria-hidden="true" />
            </Button>
            <Navbar.Toggle aria-controls="app-menu" aria-label="Toggle navigation" />
          </div>

          <Navbar.Collapse id="app-menu" className="app-menu">
            <Nav className="app-nav-links me-xl-auto">
              {links.map(({ to, title, icon }) => (
                <Nav.Link as={NavLink} to={to} key={to} onClick={() => setExpanded(false)}>
                  <i className={`bi bi-${icon}`} aria-hidden="true" />
                  {title}
                </Nav.Link>
              ))}
            </Nav>
            <div className="app-account-actions">
              <Button type="button" className="app-theme-toggle d-none d-xl-inline-flex" onClick={toggleTheme}
                aria-label={`Switch to ${nextTheme} mode`} title={`Switch to ${nextTheme} mode`}>
                <i className={`bi bi-${nextTheme === 'light' ? 'sun' : 'moon-stars'}`} aria-hidden="true" />
                {nextTheme === 'light' ? 'Light' : 'Dark'}
              </Button>
              {user ? (
                <>
                  <span className="app-account" title={user.full_name}>
                    <i className="bi bi-person-circle" aria-hidden="true" />
                    <span className="app-account-label">
                      <strong>{user.full_name}</strong>
                      <small>{user.role?.name}</small>
                    </span>
                  </span>
                  <Button type="button" className="app-account-link" onClick={handleLogout}>Sign out</Button>
                </>
              ) : (
                <Button as={NavLink} to="/login" className="app-account-link app-sign-in" onClick={() => setExpanded(false)}>Sign in</Button>
              )}
            </div>
          </Navbar.Collapse>
        </Container>
      </Navbar>
      <Container className="app-content">
        <StatusChangeNotices />
        <Outlet />
      </Container>
    </>
  )
}
