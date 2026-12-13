/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  All page routes and which roles may open them.
 */

import { createBrowserRouter, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import EventPlanningWorkspace from './components/EventPlanningWorkspace'
import { AdminEventPage } from './pages/AdminPage'
import AdminResourcesPage from './pages/AdminResourcesPage'
import AdminEventDetailsPage from './pages/AdminEventDetailsPage'
import SeriesPage from './pages/SeriesPage'
import CalendarPage from './pages/CalendarPage'
import ProtectedRoute from './components/ProtectedRoute'
import RoleRoute from './components/RoleRoute'
import { ATTENDEE_ROLES, DOOR_ROLES, MANAGER_ROLES, RUNNER_ROLES, HELPER_ROLES } from './lib/roles'
import AttendanceReportPage from './pages/AttendanceReportPage'
import CheckInScannerPage from './pages/CheckInScannerPage'
import EventAnalyticsPage from './pages/EventAnalyticsPage'
import EventDetailPage from './pages/EventDetailPage'
import EventsListPage from './pages/EventsListPage'
import LoginPage from './pages/account/LoginPage'
import RegisterPage from './pages/account/RegisterPage'
import ForgotPasswordPage from './pages/account/ForgotPasswordPage'
import VerifyOtpPage from './pages/account/VerifyOtpPage'
import ResetPasswordPage from './pages/account/ResetPasswordPage'
import DashboardPage from './pages/account/DashboardPage'
import ProfilePage from './pages/account/ProfilePage'
import ChangePasswordPage from './pages/account/ChangePasswordPage'
import AdminUsersPage from './pages/account/AdminUsersPage'
import AccountAuditLogsPage from './pages/account/AccountAuditLogsPage'
import AccessDeniedPage from './pages/account/AccessDeniedPage'
import NotFoundPage from './pages/account/EmsNotFoundPage'
import RouteErrorPage from './pages/account/RouteErrorPage'
import GuestRoute from './routes/GuestRoute'
import './styles/account.css'
import MyRegistrationsPage from './pages/MyRegistrationsPage'
import OrganizerEventsPage from './pages/OrganizerEventsPage'
import OrganizerEventDetailsPage from './pages/OrganizerEventDetailsPage'
import OrganizerParticipantsPage from './pages/OrganizerParticipantsPage'
import RegisterEventPage from './pages/RegisterEventPage'
import RegistrationDetailPage from './pages/RegistrationDetailPage'
import StaffEventsPage from './pages/StaffEventsPage'
import FeedbackEvaluationPage from './pages/FeedbackEvaluationPage'
import AdminHomePage from './pages/AdminHomePage'
import VenueBookingPage from './pages/VenueBookingPage'
import VenueManagementPage from './pages/VenueManagementPage'
import VenueOverviewPage from './pages/VenueOverviewPage'
import OrganizerVenuePage from './pages/OrganizerVenuePage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <Navigate to="/events" replace /> },
      {
        element: <GuestRoute />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
          { path: 'verify-otp', element: <VerifyOtpPage /> },
          { path: 'reset-password', element: <ResetPasswordPage /> },
        ],
      },
      { path: 'events', element: <EventsListPage /> },
      { path: 'events/:eventId', element: <EventDetailPage /> },
      {
        element: <ProtectedRoute />,
        children: [
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'change-password', element: <ChangePasswordPage /> },
          { path: '403', element: <AccessDeniedPage /> },
          // Attendee pages — members, and organizers attending
          // someone else's event. Admins manage; they don't attend.
          {
            element: <RoleRoute roles={ATTENDEE_ROLES} area="Registering for events" />,
            children: [
              { path: 'venues/details/:venueId', element: <OrganizerVenuePage /> },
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
          {
            element: <RoleRoute roles={['organizer']} area="Organizer tools" />,
            children: [
              { path: 'organizer/events/:eventId', element: <OrganizerEventDetailsPage /> },
              { path: 'organizer/planning', element: <Navigate to="/organizer/events" replace /> },
              { path: 'organizer/planning/series', element: <EventPlanningWorkspace Page={SeriesPage} /> },
              { path: 'organizer/planning/calendar', element: <EventPlanningWorkspace Page={CalendarPage} /> },
              { path: 'organizer/venues', element: <OrganizerVenuePage /> },
              { path: 'organizer/venues/:venueId', element: <OrganizerVenuePage /> },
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
          // Admin Home — system-wide Event & Organizer chart analytics.
          {
            element: <RoleRoute roles={['admin']} area="Administration" />,
            children: [
              { path: 'admin/event-planning', element: <Navigate to="/admin/events?tab=pending" replace /> },
              { path: 'admin/dashboard', element: <AdminHomePage /> },
              { path: 'admin/home', element: <Navigate to="/admin/dashboard" replace /> },
              { path: 'admin/users', element: <AdminUsersPage /> },
              { path: 'admin/audit-logs', element: <AccountAuditLogsPage /> },
              { path: 'venues', element: <VenueManagementPage /> },
              { path: 'venues/overview', element: <VenueOverviewPage /> },
              { path: 'venue-bookings', element: <VenueBookingPage /> },
              { path: 'admin/events', element: <AdminEventPage /> },
              { path: 'admin/events/:eventId', element: <AdminEventDetailsPage /> },
              { path: 'admin/resources', element: <AdminResourcesPage /> },
            ],
          },
          // Module 5: Event Feedback & Evaluation (all authenticated roles;
          // API & page enforce Participant vs Approved Staff vs Organizer Review rules).
          { path: 'feedback', element: <FeedbackEvaluationPage /> },
          { path: 'events/:eventId/feedback', element: <FeedbackEvaluationPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
