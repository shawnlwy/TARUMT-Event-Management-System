import { Button, Container, Nav, Navbar } from 'react-bootstrap'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import StatusChangeNotices from './StatusChangeNotices'
import { canAttend, canManage, homeFor, canHelpRun, roleOf } from '../lib/roles'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <>
      <Navbar expand="lg" bg="dark" variant="dark" className="border-bottom border-secondary-subtle shadow-sm">
        <Container>
          <Navbar.Brand as={NavLink} to={homeFor(user)} className="d-flex align-items-center gap-2">
            <img src="/logo-icon.png" alt="" width="28" height="28" />
            <span className="brand-name">TAR UMT EMS</span>
            <span className="brand-tag d-none d-xl-inline">Registration, Attendance &amp; Feedback</span>
          </Navbar.Brand>
          <Navbar.Toggle aria-controls="main-nav" />
          <Navbar.Collapse id="main-nav">
            <Nav className="me-auto">
              {roleOf(user) === 'admin' && (
                <Nav.Link as={NavLink} to="/admin/home">
                  Home
                </Nav.Link>
              )}
              {roleOf(user) === 'admin' && (
                <Nav.Link as={NavLink} to="/venues">
                  Venues
                </Nav.Link>
              )}
              <Nav.Link as={NavLink} to="/events">
                Events
              </Nav.Link>
              {/* Each account sees only the sides of the module it can use
                  (lib/roles.js — the same split the API enforces). */}
              {canAttend(user) && (
                <Nav.Link as={NavLink} to="/my/registrations" end={false}>
                  My registrations
                </Nav.Link>
              )}
              {canManage(user) && (
                <Nav.Link as={NavLink} to="/organizer/events">
                  {roleOf(user) === 'admin' ? 'All events' : 'My events'}
                </Nav.Link>
              )}
              {canHelpRun(user) && (
                <Nav.Link as={NavLink} to="/staff/events">
                  Staff events
                </Nav.Link>
              )}
              {user && (
                <Nav.Link as={NavLink} to="/feedback">
                  Feedback &amp; Evaluation
                </Nav.Link>
              )}
            </Nav>
            <Nav className="align-items-lg-center gap-2">
              {user ? (
                <>
                  <span className="text-secondary small">
                    <i className="bi bi-person-circle me-1" />
                    {user.full_name} <span className="badge text-bg-secondary ms-1">{user.role?.name}</span>
                  </span>
                  <Button size="sm" variant="outline-light" onClick={handleLogout}>
                    Sign out
                  </Button>
                </>
              ) : (
                <Nav.Link as={NavLink} to="/login">
                  Sign in
                </Nav.Link>
              )}
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>
      <Container className="py-4">
        <StatusChangeNotices />
        <Outlet />
      </Container>
    </>
  )
}
