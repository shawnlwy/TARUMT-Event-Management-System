import { useState } from 'react'
import { useSiteTheme } from '../lib/useSiteTheme'
import { Button, Container, Dropdown, Nav, Navbar } from 'react-bootstrap'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import StatusChangeNotices from './StatusChangeNotices'
import { canAttend, canManage, homeFor, canHelpRun, roleOf } from '../lib/roles'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [expanded, setExpanded] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const { nextTheme, toggleTheme } = useSiteTheme()
  const admin = roleOf(user) === 'admin'

  async function handleLogout() {
    setAccountOpen(false)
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
    ...(user ? [{ to: '/feedback', title: 'Feedback', icon: 'chat-square-text' }] : []),
  ]

  return (
    <>
      <Navbar expand="xl" expanded={expanded} onToggle={setExpanded} className="app-topbar" aria-label="Main navigation">
        <Container fluid className="app-topbar-inner">
          <Navbar.Brand as={NavLink} to={homeFor(user)} onClick={() => setExpanded(false)} className="app-brand">
            <span className="app-brand-mark"><img src="/logo-icon.png" alt="" width="27" height="27" /></span>
            <span className="app-brand-wordmark">TARUMT<small>Event Management</small></span>
          </Navbar.Brand>

          <Navbar.Collapse id="app-menu" className="app-menu">
            <Nav className="app-nav-links me-xl-auto">
              {links.map(({ to, title, icon }) => (
                <Nav.Link as={NavLink} to={to} key={to} onClick={() => setExpanded(false)}>
                  <i className={`bi bi-${icon}`} aria-hidden="true" />
                  {title}
                </Nav.Link>
              ))}
            </Nav>
          </Navbar.Collapse>

          <div className="app-account-actions">
            <Button type="button" className="app-theme-toggle" onClick={toggleTheme}
              aria-label={`Switch to ${nextTheme} mode`} title={`Switch to ${nextTheme} mode`}>
              <i className={`bi bi-${nextTheme === 'light' ? 'sun' : 'moon-stars'}`} aria-hidden="true" />
            </Button>
            {user ? (
              <Dropdown align="end" show={accountOpen} onToggle={setAccountOpen}
                onPointerEnter={(event) => { if (event.pointerType === 'mouse') setAccountOpen(true) }}
                onPointerLeave={(event) => { if (event.pointerType === 'mouse') setAccountOpen(false) }}>
                <Dropdown.Toggle id="app-profile-menu" className="app-account" aria-label={`Account menu for ${user.full_name}`} title={user.full_name}>
                  <i className="bi bi-person-circle" aria-hidden="true" />
                  <span className="app-account-label">{user.full_name}</span>
                </Dropdown.Toggle>
                <Dropdown.Menu className="app-profile-dropdown">
                  <Dropdown.Item as={NavLink} to="/profile" onClick={() => {
                    setAccountOpen(false)
                    setExpanded(false)
                  }}>
                    <i className="bi bi-person" aria-hidden="true" /> My Account
                  </Dropdown.Item>
                  <Dropdown.Item as="button" type="button" onClick={handleLogout}>
                    <i className="bi bi-box-arrow-right" aria-hidden="true" /> Sign Out
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown>
            ) : (
              <Button as={NavLink} to="/login" className="app-sign-in" onClick={() => setExpanded(false)}>Sign In</Button>
            )}
            <Navbar.Toggle className="d-xl-none" aria-controls="app-menu" aria-label="Toggle navigation" />
          </div>
        </Container>
      </Navbar>
      <Container className="app-content">
        <StatusChangeNotices />
        <Outlet />
      </Container>
    </>
  )
}
