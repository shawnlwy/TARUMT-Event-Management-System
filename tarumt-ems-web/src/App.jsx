import { useCallback, useRef, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import AdminPage from './pages/AdminPage'
import CalendarPage from './pages/CalendarPage'
import EventsPage from './pages/EventsPage'
import OrganizerEventsPage from './pages/OrganizerEventsPage'
import SeriesPage from './pages/SeriesPage'

function AppRoutes() {
  const { loading, isAdmin, isOrganizer } = useAuth()
  const [toast, setToast] = useState(null)
  const timerRef = useRef(null)

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type })
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setToast(null), 4500)
  }, [])

  if (loading) {
    return (
      <Layout toast={toast} onDismissToast={() => setToast(null)}>
        <div className="card empty-state">Loading session...</div>
      </Layout>
    )
  }

  return (
    <Layout toast={toast} onDismissToast={() => setToast(null)}>
      <Routes>
        <Route path="/" element={<EventsPage notify={notify} />} />
        <Route path="/calendar" element={<CalendarPage notify={notify} />} />
        <Route
          path="/organizer"
          element={isOrganizer && !isAdmin ? <OrganizerEventsPage notify={notify} /> : <Navigate to="/" replace />}
        />
        <Route
          path="/series"
          element={isOrganizer && !isAdmin ? <SeriesPage notify={notify} /> : <Navigate to="/" replace />}
        />
        <Route
          path="/admin"
          element={isAdmin ? <AdminPage notify={notify} /> : <Navigate to="/" replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
