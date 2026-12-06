import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Layout() {
  const { user, logout } = useAuth()

  return (
    <div className="app-shell">
      <header className="top-nav">
        <span className="brand">TAR UMT EMS — Registration &amp; Attendance</span>
        <nav>
          <NavLink to="/events">Events</NavLink>
          {user && <NavLink to="/my/registrations">My registrations</NavLink>}
        </nav>
        <div className="nav-user">
          {user ? (
            <>
              <span>{user.full_name} ({user.role?.name})</span>
              <button className="link-button" onClick={logout}>Sign out</button>
            </>
          ) : (
            <NavLink to="/login">Sign in</NavLink>
          )}
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
