/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  All page routes and which roles may open them.
 */

import { createBrowserRouter, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import RoleRoute from './components/RoleRoute'
import { ATTENDEE_ROLES, DOOR_ROLES, MANAGER_ROLES, RUNNER_ROLES, HELPER_ROLES } from './lib/roles'
import AttendanceReportPage from './pages/AttendanceReportPage'
import CheckInScannerPage from './pages/CheckInScannerPage'
import EventAnalyticsPage from './pages/EventAnalyticsPage'
import EventDetailPage from './pages/EventDetailPage'
import EventsListPage from './pages/EventsListPage'
import LoginPage from './pages/LoginPage'
import MyRegistrationsPage from './pages/MyRegistrationsPage'
import OrganizerEventsPage from './pages/OrganizerEventsPage'
import OrganizerParticipantsPage from './pages/OrganizerParticipantsPage'
import RegisterEventPage from './pages/RegisterEventPage'
import RegistrationDetailPage from './pages/RegistrationDetailPage'
import StaffEventsPage from './pages/StaffEventsPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/events" replace /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'events', element: <EventsListPage /> },
      { path: 'events/:eventId', element: <EventDetailPage /> },
      {
        element: <ProtectedRoute />,
        children: [
          // Attendee pages — members, and organizers attending
          // someone else's event. Admins manage; they don't attend.
          {
            element: <RoleRoute roles={ATTENDEE_ROLES} area="Registering for events" />,
            children: [
              { path: 'my/registrations', element: <MyRegistrationsPage /> },
              { path: 'my/registrations/:registrationId', element: <RegistrationDetailPage /> },
              { path: 'events/:eventId/register', element: <RegisterEventPage /> },
            ],
          },
          // Event management — organizers (their own events; the API checks
          // ownership) and admins (every event, read-only).
          {
            element: <RoleRoute roles={MANAGER_ROLES} area="Managing events" />,
            children: [
              { path: 'organizer/events', element: <OrganizerEventsPage /> },
              { path: 'events/:eventId/report', element: <AttendanceReportPage /> },
              { path: 'organizer/analytics', element: <EventAnalyticsPage /> },
            ],
          },
          // The participant list — also open to staff the organizer
          // approved for that event (the API checks which event).
          {
            element: <RoleRoute roles={DOOR_ROLES} area="Event participants" />,
            children: [{ path: 'events/:eventId/participants', element: <OrganizerParticipantsPage /> }],
          },
          // Running an event on the day — its organizer, or approved event
          // staff. Admins read participants and reports but don't scan.
          {
            element: <RoleRoute roles={RUNNER_ROLES} area="Checking people in" />,
            children: [{ path: 'events/:eventId/check-in', element: <CheckInScannerPage /> }],
          },
          // Event Staff — the events a member applied to help run.
          {
            element: <RoleRoute roles={HELPER_ROLES} area="Helping run events" />,
            children: [{ path: 'staff/events', element: <StaffEventsPage /> }],
          },
        ],
      },
    ],
  },
])
