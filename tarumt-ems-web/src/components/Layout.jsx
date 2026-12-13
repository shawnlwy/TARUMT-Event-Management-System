/**
 * Contributors: CHEE CHUUN MUN, LIEW JE YI, LIM WEI YANG, TAN LI JUN, WEE JUN ZE
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */

/**
 * Contributor: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 * Scope: Event Planning and Resource Management navigation destinations.
 */

import { useState } from "react";
import { useSiteTheme } from "../lib/useSiteTheme";
import { Button, Container, Dropdown, Nav, Navbar } from "react-bootstrap";
import { NavLink, Outlet, useMatch, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useUi } from "../context/useUi";
import StatusChangeNotices from "./StatusChangeNotices";
import { canAttend, canHelpRun, homeFor, roleOf } from "../lib/roles";
import ProfileAvatar from "./account/ProfileAvatar";

export default function Layout() {
  const { user, logout } = useAuth();
  const { notify } = useUi();
  const navigate = useNavigate();
  const accountAuditLog = useMatch("/admin/audit-logs");
  const eventTool = useMatch("/events/:eventId/:tool");
  const [expanded, setExpanded] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { nextTheme, toggleTheme } = useSiteTheme();
  const role = roleOf(user);
  const admin = role === "admin";
  const organizer = role === "organizer";
  const managingParticipants =
    organizer &&
    ["participants", "check-in", "report"].includes(eventTool?.params.tool);

  async function handleLogout() {
    setAccountOpen(false);
    await logout();
    notify("Logout successful.");
    setExpanded(false);
    navigate("/login");
  }

  const links = [
    ...(organizer ? [{ to: '/organizer/events', title: 'My Events', icon: 'clipboard-check', active: managingParticipants }] : []),
    ...(admin ? [
      { to: '/admin/dashboard', title: 'Dashboard', icon: 'speedometer2' },
      { to: '/admin/users', title: 'User Management', icon: 'people', active: Boolean(accountAuditLog) },
      { to: '/admin/resources', title: 'Resources', icon: 'boxes' },
      { to: '/venues', title: 'Venues', icon: 'geo-alt' },
      { to: '/venue-bookings', title: 'Venue Booking', icon: 'calendar-check' },
      { to: '/admin/events', title: 'Event', icon: 'calendar3' },
    ] : []),
    ...(organizer ? [{ to: '/organizer/venues', title: 'Venue', icon: 'geo-alt' }] : []),
    ...(canAttend(user) ? [{ to: '/events', title: 'Events', icon: 'calendar3', end: managingParticipants }] : []),
    ...(canAttend(user) ? [{ to: '/my/registrations', title: 'My Registrations', icon: 'ticket-perforated' }] : []),
    ...(canHelpRun(user) ? [{ to: '/staff/events', title: 'Staff Events', icon: 'people' }] : []),
    ...(user ? [{ to: '/feedback', title: 'Feedback', icon: 'chat-square-text' }] : []),
  ]

  return (
    <>
      <Navbar
        expand={admin ? "xxl" : "xl"}
        expanded={expanded}
        onToggle={setExpanded}
        className={admin ? "app-topbar app-topbar-admin" : "app-topbar"}
        aria-label="Main navigation"
      >
        <Container fluid className="app-topbar-inner">
          <Navbar.Brand
            as={NavLink}
            to={homeFor(user)}
            onClick={() => setExpanded(false)}
            className="app-brand"
          >
            <span className="app-brand-mark">
              <img src="/logo-icon.png" alt="" width="27" height="27" />
            </span>
            <span className="app-brand-wordmark">
              TARUMT<small>Event Management</small>
            </span>
          </Navbar.Brand>

          <Navbar.Collapse id="app-menu" className="app-menu">
            <Nav className="app-nav-links me-xl-auto">
              {links.map(({ to, title, icon, active, end }) => (
                <Nav.Link
                  as={NavLink}
                  to={to}
                  key={to}
                  end={end}
                  active={active}
                  aria-current={active ? "location" : undefined}
                  onClick={() => setExpanded(false)}
                >
                  <i className={`bi bi-${icon}`} aria-hidden="true" />
                  {title}
                </Nav.Link>
              ))}
            </Nav>
          </Navbar.Collapse>

          <div className="app-account-actions">
            <Button
              type="button"
              className="app-theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${nextTheme} mode`}
              title={`Switch to ${nextTheme} mode`}
            >
              <i
                className={`bi bi-${nextTheme === "light" ? "sun" : "moon-stars"}`}
                aria-hidden="true"
              />
            </Button>
            {user ? (
              <Dropdown
                align="end"
                show={accountOpen}
                onToggle={setAccountOpen}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setAccountOpen(true);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") setAccountOpen(false);
                }}
              >
                <Dropdown.Toggle
                  id="app-profile-menu"
                  className="app-account"
                  aria-label={`Account menu for ${user.full_name}`}
                  title={user.full_name}
                >
                  <span className="app-account-avatar">
                    <ProfileAvatar user={user} />
                  </span>
                  <span className="app-account-label">{user.full_name}</span>
                </Dropdown.Toggle>
                <Dropdown.Menu className="app-profile-dropdown">
                  <Dropdown.Item
                    as={NavLink}
                    to="/profile"
                    onClick={() => {
                      setAccountOpen(false);
                      setExpanded(false);
                    }}
                  >
                    <i className="bi bi-person" aria-hidden="true" /> My Profile
                  </Dropdown.Item>
                  <Dropdown.Item
                    as={NavLink}
                    to="/change-password"
                    onClick={() => {
                      setAccountOpen(false);
                      setExpanded(false);
                    }}
                  >
                    <i className="bi bi-shield-lock" aria-hidden="true" />{" "}
                    Security
                  </Dropdown.Item>
                  <Dropdown.Item
                    as="button"
                    type="button"
                    onClick={handleLogout}
                  >
                    <i className="bi bi-box-arrow-right" aria-hidden="true" />{" "}
                    Sign Out
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown>
            ) : (
              <Button
                as={NavLink}
                to="/login"
                className="app-sign-in"
                onClick={() => setExpanded(false)}
              >
                Sign In
              </Button>
            )}
            <Navbar.Toggle
              className={admin ? "d-xxl-none" : "d-xl-none"}
              aria-controls="app-menu"
              aria-label="Toggle navigation"
            />
          </div>
        </Container>
      </Navbar>
      <Container className="app-content">
        <StatusChangeNotices />
        <Outlet />
      </Container>
    </>
  );
}
