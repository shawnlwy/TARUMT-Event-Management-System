import { createBrowserRouter, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import AttendanceReportPage from './pages/AttendanceReportPage'
import CheckInScannerPage from './pages/CheckInScannerPage'
import EventsListPage from './pages/EventsListPage'
import LoginPage from './pages/LoginPage'
import MyRegistrationsPage from './pages/MyRegistrationsPage'
import OrganizerParticipantsPage from './pages/OrganizerParticipantsPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/events" replace /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'events', element: <EventsListPage /> },
      {
        element: <ProtectedRoute />,
        children: [
          { path: 'my/registrations', element: <MyRegistrationsPage /> },
          { path: 'events/:eventId/participants', element: <OrganizerParticipantsPage /> },
          { path: 'events/:eventId/check-in', element: <CheckInScannerPage /> },
          { path: 'events/:eventId/report', element: <AttendanceReportPage /> },
        ],
      },
    ],
  },
])
