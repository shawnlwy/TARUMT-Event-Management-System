import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import client from '../api/client'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export default function AttendanceReportPage() {
  const { eventId } = useParams()
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    client
      .get(`/api/events/${eventId}/attendance-report`)
      .then((res) => setSummary(res.data))
      .catch((err) =>
        setError(err.response?.status === 403 ? "You don't manage this event." : 'Failed to load.'),
      )
  }, [eventId])

  if (error) return <p className="error">{error}</p>
  if (!summary) return <p className="page-loading">Loading report…</p>

  return (
    <div className="page">
      <h1>Attendance report</h1>
      <h2>{summary.event_title}</h2>

      <div className="stat-grid">
        <Stat label="Registered" value={summary.registered_count} />
        <Stat label="Attended" value={summary.attended_count} />
        <Stat label="No-shows" value={summary.no_show_count} />
        <Stat label="Waitlisted" value={summary.waitlisted_count} />
        <Stat label="Cancelled" value={summary.cancelled_count} />
        <Stat label="Attendance rate" value={`${summary.attendance_rate}%`} />
      </div>

      <a
        className="button-link"
        href={`${API_URL}/api/events/${eventId}/attendance-report/export`}
        target="_blank"
        rel="noreferrer"
      >
        Export CSV
      </a>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="card stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}
